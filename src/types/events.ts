/**
 * Custom DOM events used to bridge components that are not in the same subtree.
 *
 * Declaring them on WindowEventMap is what lets addEventListener/dispatchEvent
 * be typed at the call sites instead of cast to `any`.
 */

export interface NodeDroppedDetail {
  draggedNodeId: string;
  targetNodeId: string;
}

declare global {
  interface WindowEventMap {
    'node-dropped': CustomEvent<NodeDroppedDetail>;
  }
}

export {};
