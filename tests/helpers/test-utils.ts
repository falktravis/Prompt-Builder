import { Page, expect } from '@playwright/test';

/**
 * Test utilities for Prompt Builder e2e tests
 */

export class PromptBuilderTestUtils {
  constructor(private page: Page) {}

  /**
   * Wait for the app to fully load
   */
  async waitForAppToLoad() {
    // Wait for the main layout to be visible
    await this.page.waitForSelector('#side-bar', { state: 'visible' });
    await this.page.waitForSelector('#content', { state: 'visible' });
    
    // Wait for the app to be initialized
    await this.page.waitForTimeout(1000);
  }

  /**
   * Get the sidebar element
   */
  getSidebar() {
    return this.page.locator('#side-bar');
  }

  /**
   * Get the content/prompt editor element
   */
  getPromptEditor() {
    return this.page.locator('#content');
  }

  /**
   * Get the menu bar
   */
  getMenuBar() {
    return this.page.locator('.menu-bar');
  }

  /**
   * Create a new prompt
   */
  async createNewPrompt(name?: string) {
    const addButton = this.page.locator('.prompt-tabs .add-prompt-btn');
    if (await addButton.isVisible()) {
      await addButton.click();
    } else {
      // If no prompts exist, click the create prompt button in empty state
      await this.page.locator('button:has-text("Create Prompt")').click();
    }
    
    if (name) {
      await this.renameActivePrompt(name);
    }
  }

  /**
   * Rename the active prompt
   */
  async renameActivePrompt(name: string) {
    const promptTitle = this.page.locator('.prompt-main-title-display');
    await promptTitle.click();
    
    const input = this.page.locator('.prompt-main-title-input');
    await input.fill(name);
    await input.press('Enter');
  }

  /**
   * Add a new section to the current prompt
   */
  async addNewSection() {
    await this.page.locator('button:has-text("New Section")').click();
  }

  /**
   * Create a new folder in the component library
   */
  async createFolder(parentFolderId: string, folderName: string) {
    // Right-click on parent folder to open context menu
    const parentFolder = this.page.locator(`[data-node-id="${parentFolderId}"]`);
    await parentFolder.click({ button: 'right' });
    
    // Click "Add Folder" option
    await this.page.locator('text=Add Folder').click();
    
    // Type folder name
    const input = this.page.locator('.new-folder-input');
    await input.fill(folderName);
    await input.press('Enter');
  }

  /**
   * Create a new component in the component library
   */
  async createComponent(parentFolderId: string, componentData: {
    name: string;
    type: 'instruction' | 'role' | 'context' | 'format' | 'style';
    content: string;
  }) {
    // Right-click on parent folder to open context menu
    const parentFolder = this.page.locator(`[data-node-id="${parentFolderId}"]`);
    await parentFolder.click({ button: 'right' });
    
    // Click "Add Component" option
    await this.page.locator('text=Add Component').click();
    
    // Fill component modal
    await this.page.locator('#componentName').fill(componentData.name);
    await this.page.locator('#componentType').selectOption(componentData.type);
    await this.page.locator('#componentContent').fill(componentData.content);
    
    // Submit
    await this.page.locator('button:has-text("Create")').click();
  }

  /**
   * Open settings modal
   */
  async openSettings() {
    await this.page.locator('button[title="Settings"]').click();
  }

  /**
   * Open community library modal
   */
  async openCommunityLibrary() {
    await this.page.locator('button[title="Community Library"]').click();
  }

  /**
   * Copy prompt to clipboard
   */
  async copyPrompt() {
    await this.page.locator('button:has-text("Copy Prompt")').click();
  }

  /**
   * Drag and drop a component to a section
   */
  async dragComponentToSection(componentId: string, sectionIndex: number) {
    const component = this.page.locator(`[data-node-id="${componentId}"]`);
    const sectionsContainer = this.page.locator('.sections-container');
    
    // Get the drop target position
    const sections = sectionsContainer.locator('.section');
    const sectionCount = await sections.count();
    
    if (sectionIndex >= sectionCount) {
      // Drop at the end
      await component.dragTo(sectionsContainer);
    } else {
      // Drop at specific position
      const targetSection = sections.nth(sectionIndex);
      await component.dragTo(targetSection);
    }
  }

  /**
   * Wait for a modal to be visible
   */
  async waitForModal(modalSelector: string) {
    await this.page.waitForSelector(modalSelector, { state: 'visible' });
  }

  /**
   * Close a modal
   */
  async closeModal() {
    await this.page.locator('.modal-close, button:has-text("Cancel")').first().click();
  }

  /**
   * Get the current prompt text
   */
  async getPromptText(): Promise<string> {
    const sections = this.page.locator('.section-input');
    const sectionCount = await sections.count();
    
    let promptText = '';
    for (let i = 0; i < sectionCount; i++) {
      const sectionContent = await sections.nth(i).inputValue();
      promptText += sectionContent + '\n';
    }
    
    return promptText.trim();
  }

  /**
   * Assert that an element is visible
   */
  async assertVisible(selector: string) {
    await expect(this.page.locator(selector)).toBeVisible();
  }

  /**
   * Assert that an element contains specific text
   */
  async assertContainsText(selector: string, text: string) {
    await expect(this.page.locator(selector)).toContainText(text);
  }

  /**
   * Assert that there are a specific number of elements
   */
  async assertElementCount(selector: string, count: number) {
    await expect(this.page.locator(selector)).toHaveCount(count);
  }
} 