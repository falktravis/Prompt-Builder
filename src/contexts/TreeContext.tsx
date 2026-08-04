/**
 * TreeContext
 * Manages the component and folder tree structure
 */

import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback, useMemo, useRef } from "react";
import { TreeNode, FolderType, ComponentType } from "../types";
import type { ComponentLibraryRow } from "../lib/dbRows";
import { resolveSectionType } from "../lib/frameworkTypes";
import { v4 as uuidv4 } from 'uuid';
// import { supabase } from '../lib/supabaseClient'; // REMOVED
// import { useAuth } from './AuthContext'; // REMOVED
import { useAppContext } from './AppContext';
import { useToast } from './ToastContext';
import { parseLoadedData } from "../utils/fileUtils";

import { 
  insertNode, 
  removeNode, 
  isDescendant, 
  moveNodeInTree,
  moveNodeUp,
  moveNodeDown,
  findNodeById as findNodeByIdUtil,
  updateNodeById,
  normalizeExpansionState // Added
} from "../utils/treeUtils";
import { debounce } from "../utils/debounce";

// Initial tree data - ID should be string
const INITIAL_TREE_DATA_ROOT_ID = uuidv4(); 
const INITIAL_TREE_DATA: FolderType[] = [
  {
    id: INITIAL_TREE_DATA_ROOT_ID,
    name: "Components",
    type: "folder",
    children: [],
    expanded: true,
  },
];

// Context type definition
type TreeContextType = {
  treeData: FolderType[];
  setTreeData: React.Dispatch<React.SetStateAction<FolderType[]>>;
  selectedNode: TreeNode | null;
  setSelectedNode: React.Dispatch<React.SetStateAction<TreeNode | null>>;
  isComponentModalOpen: boolean;
  setComponentModalOpen: (open: boolean) => void;
  componentBeingEdited: ComponentType | null;
  setComponentBeingEdited: React.Dispatch<React.SetStateAction<ComponentType | null>>;
  handleAddFolder: (parentId: string, name: string) => void;
  handleAddComponent: (parentId: string, componentData: Omit<ComponentType, "id" | "type">) => void;
  handleUpdateComponent: (component: ComponentType) => void;
  createComponentInLibrary: (params: {
    component: Omit<ComponentType, "id" | "type">;
    folderId?: string;
    newFolderName?: string;
  }) => ComponentType | null;
  handleDeleteNode: (nodeId: string) => void;
  handleNodeDrop: (draggedNodeId: string, targetNodeId: string) => void;
  handleMoveNodeUp: (nodeId: string) => void;
  handleMoveNodeDown: (nodeId: string) => void;
  isTreeLoading: boolean;
  handleToggleFolderExpand: (folderId: string) => void;
};

// Create context with default values
const TreeContext = createContext<TreeContextType>({
  treeData: INITIAL_TREE_DATA, 
  setTreeData: () => {},
  selectedNode: null,
  setSelectedNode: () => {},
  isComponentModalOpen: false,
  setComponentModalOpen: () => {},
  componentBeingEdited: null,
  setComponentBeingEdited: () => {},
  handleAddFolder: () => {},
  handleAddComponent: () => {},
  handleUpdateComponent: () => {},
  createComponentInLibrary: () => null,
  handleDeleteNode: () => {},
  handleNodeDrop: () => {},
  handleMoveNodeUp: () => {},
  handleMoveNodeDown: () => {},
  isTreeLoading: true,
  handleToggleFolderExpand: () => {},
});

export const useTreeContext = () => useContext(TreeContext);

type TreeProviderProps = {
  children: ReactNode;
};

/**
 * Normalizes the folder-expansion flag coming back from the API.
 *
 * SQLite has no boolean type, so `is_expanded` arrives as the number 1 or 0.
 * Comparing it against `true` (as the tree build used to) is always false,
 * which silently collapsed every folder on load.
 */
const toExpandedBoolean = (value: unknown, fallback: boolean): boolean => {
  if (value === undefined || value === null) return fallback;
  return value === 1 || value === true || value === '1';
};

export const TreeProvider = ({ children }: TreeProviderProps) => {
  const [treeData, setTreeData] = useState<FolderType[]>(INITIAL_TREE_DATA);
  const [selectedNode, setSelectedNode] = useState<TreeNode | null>(null);

  /**
   * Every node id this client has seen or created. The server deletes exactly
   * `knownIds − (ids in the saved tree)`, so rows created by the ingest API
   * after our last fetch — which are absent from this set — survive our saves
   * instead of being wiped by a full-table replace.
   */
  const knownNodeIdsRef = useRef<Set<string>>(new Set());

  const rememberNodeIds = useCallback((nodes: TreeNode[]) => {
    nodes.forEach(node => {
      knownNodeIdsRef.current.add(node.id);
      if (node.type === 'folder' && node.children) {
        rememberNodeIds(node.children);
      }
    });
  }, []);
  const [isComponentModalOpen, setComponentModalOpen] = useState(false);
  const [componentBeingEdited, setComponentBeingEdited] = useState<ComponentType | null>(null);
  const { appInitialized } = useAppContext();
  const { showToast } = useToast();
  const [isTreeLoading, setIsTreeLoading] = useState<boolean>(true);

  // The tree save debouncer is created once and must keep a stable identity, so
  // it reaches the toast through a ref rather than closing over it
  const showToastRef = useRef(showToast);
  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  const treeDataRef = React.useRef(treeData);
  useEffect(() => {
    treeDataRef.current = treeData;
  }, [treeData]);

  const isEffectivelyInitialOrEmpty = useCallback((data: FolderType[] | null | undefined): boolean => {
    if (!data || data.length === 0) {
      return true;
    }
    if (data.length === 1 && data[0].id === INITIAL_TREE_DATA_ROOT_ID && data[0].name === "Components" && data[0].type === "folder" && (!data[0].children || data[0].children.length === 0)) {
      return true;
    }
    return false;
  }, []); 

  const fetchAndParseStarterKit = useCallback(async (): Promise<FolderType[] | null> => {
    try {
      const response = await fetch('/starter-kit.json');
      if (!response.ok) {
        console.error("Failed to fetch starter-kit.json:", response.statusText);
        return null;
      }
      const jsonData = await response.json();
      const { tree } = parseLoadedData(jsonData); 
      return tree as FolderType[]; 
    } catch (error) {
      console.error("Error fetching or parsing starter-kit.json:", error);
      return null;
    }
  }, []); 
  // Function to transform flat list from API to tree structure
  // This assumes the API returns a flat list with parent_id references.
  // If the API returns a nested structure, this will need to be adjusted.
  const buildTreeFromApiData = useCallback((apiItems: ComponentLibraryRow[]): FolderType[] => {
    // First, check if we have a root "Components" folder in the API data
    const rootFolderFromApi = apiItems.find(item =>
      item.item_type === 'folder' &&
      item.name === "Components" &&
      item.parent_id === null
    );

    // Create a map for quick lookup of items by ID
    const itemMap: { [id: string]: TreeNode & { children?: TreeNode[], parent_id?: string | null, is_expanded?: boolean } } = {};
    
    // Define the final root folder that we'll return
    // Use the ID from API if it exists, otherwise use our constant ID
    const rootFolder: FolderType = {
        id: rootFolderFromApi ? rootFolderFromApi.id : INITIAL_TREE_DATA_ROOT_ID,
        name: "Components",
        type: "folder",
        children: [],
        expanded: rootFolderFromApi
          ? toExpandedBoolean(rootFolderFromApi.is_expanded, true)
          : true,
    };

    // Add the root folder to our map
    itemMap[rootFolder.id] = rootFolder;

    // Process all items from the API
    apiItems.forEach(item => {
        // Skip the root folder as we already processed it
        if (item.id === rootFolder.id) {
            return;
        }

        let treeNode:
        | (ComponentType & { parent_id?: string | null })
        | (FolderType & { parent_id?: string | null });

        if (item.item_type === 'folder') {
            treeNode = {
                id: item.id,
                name: item.name,
                type: "folder",
                children: [],
                expanded: toExpandedBoolean(item.is_expanded, false),
                parent_id: item.parent_id,
            };
        } else { // component
            treeNode = {
                id: item.id,
                name: item.name,
                type: "component",
                content: item.content ?? '',
                // A row written before a type was renamed would otherwise put an
                // unknown string into a typed field
                componentType: resolveSectionType(item.component_type ?? undefined),
                parent_id: item.parent_id,
            };
        }
        itemMap[treeNode.id] = treeNode;
    });    // Build the tree structure by connecting children to their parents
    Object.values(itemMap).forEach(item => {
        if (item.id === rootFolder.id) return; // Skip the root folder

        if (item.parent_id && itemMap[item.parent_id]) {
            const parentFolder = itemMap[item.parent_id] as FolderType;
            if (parentFolder.type === 'folder') {
                parentFolder.children.push(item as TreeNode);
            }
        } else if (item.parent_id === null || !itemMap[item.parent_id!]) {
            // Items without a parent_id or with an invalid parent_id become direct children of the root folder
            rootFolder.children.push(item as TreeNode);
        }
    });
    
    // Return the single root folder as our tree
    return [rootFolder];
  }, []);


  // Debounced function to save the entire tree to the API.
  // Created once via useMemo, not useCallback(debounce(...)): re-creating the
  // debouncer would drop whatever save is sitting in its timer.
  const saveTreeToApi = useMemo(() => debounce(async (currentTreeData: FolderType[]) => {
    console.log('[TreeContext] Attempting to save tree to API');
    try {
      // We need to decide on the API endpoint and payload structure.
      // Option 1: A single endpoint that accepts the entire tree.
      // Option 2: Individual endpoints for create/update/delete of folders and components.
      // For now, let's assume a POST to /api/components with the whole tree.
      // The API would then be responsible for diffing and updating.
      // This requires the /api/components POST route to handle an array of FolderType.
      // Anything we are about to save is, by definition, known to us
      rememberNodeIds(currentTreeData);

      const response = await fetch('/api/components', { // This might need to be a PUT or a new endpoint e.g. /api/tree
        method: 'POST', // Or PUT if replacing the whole tree
        headers: { 'Content-Type': 'application/json' },
        // knownIds scopes the server's deletions to nodes we are authoritative
        // about, so concurrently ingested rows are not destroyed
        body: JSON.stringify({
          tree: currentTreeData,
          knownIds: Array.from(knownNodeIdsRef.current),
        }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Failed to save tree to API:', errorData.error || response.statusText);
        showToastRef.current(
          `Could not save the component library: ${errorData.error || response.statusText}`
        );
      } else {
        console.log('[TreeContext] Tree data successfully saved to API.');
        // The response carries the full library (including rows this client did
        // not know about), but adopting it here would fight the optimistic
        // update mid-edit. Reconciliation happens on the next load instead.
      }
    } catch (error) {
      console.error('[TreeContext] Error saving tree to API:', error);
      showToastRef.current('Could not save the component library. Check that the server is running.');
    }
  }, 2500), [rememberNodeIds]);


  useEffect(() => {
    const loadInitialTreeData = async () => {
      if (!appInitialized) {
        setIsTreeLoading(false); 
        return;
      }
      setIsTreeLoading(true);

      try {
        const response = await fetch('/api/components');
        if (response.ok) {
          const apiItemsFlat = await response.json(); // Expecting flat list from API
          
          if (apiItemsFlat && Array.isArray(apiItemsFlat) && apiItemsFlat.length > 0) {
            // Every row we just loaded is a node we are authoritative about
            apiItemsFlat.forEach((item: { id?: string }) => {
              if (item?.id) knownNodeIdsRef.current.add(item.id);
            });
            const structuredTree = buildTreeFromApiData(apiItemsFlat);
            const normalizedTree = normalizeExpansionState(structuredTree, true) as FolderType[]; // Root is expanded
            setTreeData(normalizedTree);
          } else {
            // API returned empty or invalid data, try starter kit
            const starterKitTree = await fetchAndParseStarterKit();
            if (starterKitTree) {
              // Starter kit is already FolderType[] and should have expansion state
              const normalizedStarterKit = normalizeExpansionState(starterKitTree, true) as FolderType[];
              setTreeData(normalizedStarterKit);
              saveTreeToApi(normalizedStarterKit); 
            } else {
              setTreeData(INITIAL_TREE_DATA); 
            }
          }
        } else {
          console.error("[TreeContext|useEffect] Error fetching from API:", response.statusText);
          const starterKitTree = await fetchAndParseStarterKit();
          if (starterKitTree) {
            const normalizedStarterKit = normalizeExpansionState(starterKitTree, true) as FolderType[];
            setTreeData(normalizedStarterKit);
          } else {
            setTreeData(INITIAL_TREE_DATA);
          }
        }
      } catch (e) {
        console.error("[TreeContext|useEffect] General error during initial tree load:", e);
        try {
            const starterKitTree = await fetchAndParseStarterKit();
            if (starterKitTree) {
                const normalizedStarterKit = normalizeExpansionState(starterKitTree, true) as FolderType[];
                setTreeData(normalizedStarterKit);
            } else {
                setTreeData(INITIAL_TREE_DATA);
            }
        } catch (starterKitError) {
            console.error("Error loading starter kit as fallback:", starterKitError);
            setTreeData(INITIAL_TREE_DATA);
        }
      } finally {
        setIsTreeLoading(false);
      }
    };

    loadInitialTreeData();
  }, [appInitialized, fetchAndParseStarterKit, saveTreeToApi, buildTreeFromApiData]);

  // Effect to save tree data to API when it changes
  useEffect(() => {
    // Only save if not loading, app is initialized, and treeData is not the initial empty state.
    // The check for INITIAL_TREE_DATA might be too simplistic if user intentionally clears to this state.
    // However, saveTreeToApi will be called after load if starter kit is used.
    if (!isTreeLoading && appInitialized && treeData !== INITIAL_TREE_DATA) { 
      // Check if treeData is not the default initial one to avoid saving it on first load if API was empty
      // This condition needs to be robust. Comparing arrays/objects directly is tricky.
      // A better check might be if the treeData reference is different from the initial constant
      // or if it has more than the initial root folder with no children.
      if (!isEffectivelyInitialOrEmpty(treeData)) {
          saveTreeToApi(treeData);
      }
    }
  }, [treeData, appInitialized, isTreeLoading, saveTreeToApi, isEffectivelyInitialOrEmpty]);

  const handleAddFolder = (parentId: string, name: string) => {
    const newFolderId = uuidv4();
    const newFolder: FolderType = {
      id: newFolderId,
      name,
      type: "folder",
      children: [],
      expanded: false, 
    };
    // Optimistic update
    const newTreeData = insertNode(treeDataRef.current, parentId, newFolder);
    setTreeData(newTreeData);
    setSelectedNode(newFolder);
    // saveTreeToApi will be called by the useEffect watching treeData
  };

  const handleAddComponent = (parentId: string, componentData: Omit<ComponentType, "id" | "type">) => {
    const newComponent: ComponentType = {
      ...componentData,
      id: uuidv4(),
      type: "component",
    };
    // Optimistic update
    const newTreeData = insertNode(treeDataRef.current, parentId, newComponent);
    setTreeData(newTreeData);
    // saveTreeToApi will be called by the useEffect watching treeData
  };

  /**
   * Creates a library component, optionally inside a brand-new folder, in a
   * single tree update.
   *
   * Doing this as two calls (handleAddFolder then handleAddComponent) would
   * lose the component: both read `treeDataRef.current`, which is only
   * refreshed in an effect, so the second call would not yet see the new
   * folder and `insertNode` would find no matching parent.
   *
   * @returns The created component, or null if the destination can't be resolved
   */
  const createComponentInLibrary = useCallback((params: {
    component: Omit<ComponentType, "id" | "type">;
    folderId?: string;
    newFolderName?: string;
  }): ComponentType | null => {
    const newComponent: ComponentType = {
      ...params.component,
      id: uuidv4(),
      type: "component",
    };

    // One snapshot, both inserts — so the folder is guaranteed to be present
    // in the tree the component is inserted into
    const currentTree = treeDataRef.current;
    const rootId = currentTree[0]?.id;
    if (!rootId) return null;

    let next = currentTree;
    let parentId = params.folderId || rootId;

    const trimmedFolderName = params.newFolderName?.trim();
    if (trimmedFolderName) {
      // New folders are created directly under the library root
      const newFolder: FolderType = {
        id: uuidv4(),
        name: trimmedFolderName,
        type: "folder",
        children: [],
        expanded: true,
      };
      next = insertNode(next, rootId, newFolder);
      parentId = newFolder.id;
    }

    next = insertNode(next, parentId, newComponent);
    setTreeData(next);

    return newComponent;
  }, [setTreeData, treeDataRef]);

  const handleUpdateComponent = (componentToUpdate: ComponentType) => {
    // Optimistic update
    const updateInTree = (nodes: TreeNode[]): TreeNode[] => {
        return nodes.map(node => {
            if (node.id === componentToUpdate.id && node.type === "component") {
                return componentToUpdate; 
            }
            if (node.type === "folder") {
                return { ...node, children: updateInTree(node.children) };
            }
            return node;
        });
    };
    setTreeData(prevTree => updateInTree(prevTree) as FolderType[]);
    // saveTreeToApi will be called by the useEffect watching treeData
  };

  const handleDeleteNode = (nodeId: string) => {
    // Optimistic update
    const newTreeData = removeNode(treeDataRef.current, nodeId);
    setTreeData(newTreeData);

    if (selectedNode && selectedNode.id === nodeId) {
      setSelectedNode(null);
    }
    // saveTreeToApi will be called by the useEffect watching treeData
  };

  const handleMoveNodeUp = (nodeId: string) => {
    const newTreeData = moveNodeUp(treeDataRef.current, nodeId);
    setTreeData(newTreeData);
    // saveTreeToApi will be called by the useEffect watching treeData
  };

  const handleMoveNodeDown = (nodeId: string) => {
    const newTreeData = moveNodeDown(treeDataRef.current, nodeId);
    setTreeData(newTreeData);
    // saveTreeToApi will be called by the useEffect watching treeData
  };

  const handleNodeDrop = (draggedNodeId: string, targetNodeId: string) => {
    const currentTree = treeDataRef.current;
    const draggedNode = findNodeByIdUtil(currentTree, draggedNodeId);
    const targetNode = findNodeByIdUtil(currentTree, targetNodeId); 
    
    if (!draggedNode || !targetNode) return;
    
    const actualTargetFolderId = targetNodeId;
    if (targetNode.type !== "folder") {
        // This logic needs to find the parent of targetNode if it's a component.
        // For now, we assume targetNodeId is a folder or we need a findParent function.
        // Let's simplify: if target is not a folder, disallow or find parent.
        // This is complex. Let's assume targetNodeId is always a valid folder drop target for now.
        console.warn("Complex drop target, assuming targetNodeId is a folder.");
        // A better approach: moveNodeInTree should take the target *parent* ID.
        // If targetNode is a component, the drop should be on its parent.
        // This requires findParent(targetNodeId) or similar.
    }

    if (draggedNode.type === "folder" && isDescendant(targetNode as FolderType, draggedNode as FolderType)) {
      console.warn("Cannot drop a folder into its own descendant.");
      return;
    }

    // Optimistic update
    const newTreeData = moveNodeInTree(currentTree, draggedNodeId, actualTargetFolderId);
    setTreeData(newTreeData);
    // saveTreeToApi will be called by the useEffect watching treeData
  };

  const handleToggleFolderExpand = (folderId: string) => {
    const currentTree = treeDataRef.current;
    const nodeToUpdate = findNodeByIdUtil(currentTree, folderId);
    if (nodeToUpdate && nodeToUpdate.type === 'folder') {
        const currentFolder = nodeToUpdate as FolderType;
        const updates: Partial<FolderType> = { expanded: !currentFolder.expanded };
        const newTreeData = updateNodeById(currentTree, folderId, updates);
        setTreeData(newTreeData); 
        // saveTreeToApi will be called by the useEffect watching treeData
    }
  };

  return (
    <TreeContext.Provider value={{
      treeData, 
      setTreeData, 
      selectedNode, 
      setSelectedNode, 
      isComponentModalOpen, 
      setComponentModalOpen, 
      componentBeingEdited, 
      setComponentBeingEdited, 
      createComponentInLibrary,
      handleAddFolder, 
      handleAddComponent, 
      handleUpdateComponent, 
      handleDeleteNode, 
      handleNodeDrop,
      handleMoveNodeUp,
      handleMoveNodeDown,
      isTreeLoading,
      handleToggleFolderExpand, 
    }}>
      {children}
    </TreeContext.Provider>
  );
};