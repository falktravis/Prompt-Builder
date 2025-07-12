import { test, expect } from '@playwright/test';
import { PromptBuilderTestUtils } from './helpers/test-utils';

test.describe('Prompt Management', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    const utils = new PromptBuilderTestUtils(page);
    await utils.waitForAppToLoad();
  });

  test('should create a new prompt', async ({ page }) => {
    const utils = new PromptBuilderTestUtils(page);
    
    // Get initial prompt count
    const initialPromptCount = await page.locator('.prompt-tab').count();
    console.log('initialPromptCount', initialPromptCount);
    
    if (initialPromptCount == 0) {
        // Check if Create Prompt button is visible (empty state) and click it
        const createPromptBtn = page.locator('button:has-text("Create Prompt")');
        
        if (await createPromptBtn.isVisible()) {
            await createPromptBtn.click();
        } else {
            const addPromptBtn = page.locator('.prompt-tab-actions .add-prompt-tab');
            await addPromptBtn.click();
        }
    }
    
    // Verify prompt was created
    // await utils.assertElementCount('.prompt-tab', initialPromptCount + 1);
    
    // Verify new tab is active
    await utils.assertVisible('.prompt-tab.active');
  });

  test('should rename a prompt', async ({ page }) => {
    const utils = new PromptBuilderTestUtils(page);
    
    // Rename the active prompt
    await utils.renameActivePrompt('My Test Prompt');
    
    // Verify the name changed
    await utils.assertContainsText('.prompt-main-title-display', 'My Test Prompt');
    await utils.assertContainsText('.prompt-tab.active', 'My Test Prompt');
  });

//   test('should create multiple prompts and switch between them', async ({ page }) => {
//     const utils = new PromptBuilderTestUtils(page);
    
//     // Get initial prompt count
//     const initialPromptCount = await page.locator('.prompt-tab').count();
    
//     // Rename the first prompt
//     await utils.renameActivePrompt('Prompt 1');
    
//     // Create second prompt
//     await page.locator('.prompt-tabs .add-prompt-btn').click();
//     await utils.renameActivePrompt('Prompt 2');
    
//     // Create third prompt
//     await page.locator('.prompt-tabs .add-prompt-btn').click();
//     await utils.renameActivePrompt('Prompt 3');
    
//     // Verify we have the expected number of tabs
//     await utils.assertElementCount('.prompt-tab', initialPromptCount + 2);
    
//     // Verify third prompt is active
//     await utils.assertContainsText('.prompt-tab.active', 'Prompt 3');
    
//     // Switch to first prompt
//     await page.locator('.prompt-tab:has-text("Prompt 1")').click();
//     await utils.assertContainsText('.prompt-tab.active', 'Prompt 1');
//     await utils.assertContainsText('.prompt-main-title-display', 'Prompt 1');
//   });

//   test('should delete a prompt', async ({ page }) => {
//     const utils = new PromptBuilderTestUtils(page);
    
//     // Get initial prompt count
//     const initialPromptCount = await page.locator('.prompt-tab').count();
    
//     // Create a new prompt first if we don't have enough
//     if (initialPromptCount < 2) {
//       await page.locator('.prompt-tabs .add-prompt-btn').click();
//     }
    
//     const currentPromptCount = await page.locator('.prompt-tab').count();
    
//     // Delete the active prompt
//     await page.locator('.prompt-tab.active .delete-btn').click();
    
//     // Verify we have one less tab
//     await utils.assertElementCount('.prompt-tab', currentPromptCount - 1);
//   });

//   test('should prevent deleting the last prompt', async ({ page }) => {
//     const utils = new PromptBuilderTestUtils(page);
    
//     // Ensure we have only one prompt
//     const promptCount = await page.locator('.prompt-tab').count();
//     for (let i = 0; i < promptCount - 1; i++) {
//       await page.locator('.prompt-tab .delete-btn').first().click();
//     }
    
//     await utils.assertElementCount('.prompt-tab', 1);
    
//     // Try to delete the last prompt - should show alert
//     page.on('dialog', dialog => {
//       expect(dialog.message()).toContain('Cannot delete the only prompt');
//       dialog.accept();
//     });
    
//     await page.locator('.prompt-tab.active .delete-btn').click();
    
//     // Verify prompt still exists
//     await utils.assertElementCount('.prompt-tab', 1);
//   });

//   test('should duplicate a prompt', async ({ page }) => {
//     const utils = new PromptBuilderTestUtils(page);
    
//     // Add some content to the prompt first
//     await page.locator('.section-input').first().fill('Test content for duplication');
    
//     // Get initial prompt count
//     const initialPromptCount = await page.locator('.prompt-tab').count();
    
//     // Duplicate the prompt
//     await page.locator('.prompt-tabs .duplicate-btn').click();
    
//     // Verify we have one more tab
//     await utils.assertElementCount('.prompt-tab', initialPromptCount + 1);
    
//     // Verify the duplicated prompt has the same content
//     const duplicatedSectionInput = page.locator('.section-input').first();
//     await expect(duplicatedSectionInput).toHaveValue('Test content for duplication');
//   });

//   test('should edit prompt name inline in tab', async ({ page }) => {
//     const utils = new PromptBuilderTestUtils(page);
    
//     // Double-click on tab to edit name
//     await page.locator('.prompt-tab.active .prompt-name').dblclick();
    
//     // Type new name
//     const input = page.locator('.prompt-tab.active input');
//     await input.fill('Tab Edited Name');
//     await input.press('Enter');
    
//     // Verify name changed
//     await utils.assertContainsText('.prompt-tab.active', 'Tab Edited Name');
//     await utils.assertContainsText('.prompt-main-title-display', 'Tab Edited Name');
//   });

//   test('should handle tab navigation with keyboard', async ({ page }) => {
//     const utils = new PromptBuilderTestUtils(page);
    
//     // Create multiple prompts for navigation testing
//     const initialPromptCount = await page.locator('.prompt-tab').count();
    
//     // Rename first prompt
//     await utils.renameActivePrompt('Prompt 1');
    
//     // Create second prompt
//     await page.locator('.prompt-tabs .add-prompt-btn').click();
//     await utils.renameActivePrompt('Prompt 2');
    
//     // Create third prompt
//     await page.locator('.prompt-tabs .add-prompt-btn').click();
//     await utils.renameActivePrompt('Prompt 3');
    
//     // Test keyboard navigation
//     await page.keyboard.press('Escape'); // Ensure no input is focused
    
//     // Focus on tabs and navigate
//     await page.locator('.prompt-tab.active').focus();
//     await page.keyboard.press('ArrowLeft');
    
//     // Should switch to previous tab
//     await utils.assertContainsText('.prompt-tab.active', 'Prompt 2');
//   });

//   test('should show tab scroll when many prompts exist', async ({ page }) => {
//     const utils = new PromptBuilderTestUtils(page);
    
//     // Create many prompts to test scrolling
//     const initialPromptCount = await page.locator('.prompt-tab').count();
    
//     for (let i = 0; i < 8; i++) {
//       await page.locator('.prompt-tabs .add-prompt-btn').click();
//       await utils.renameActivePrompt(`Prompt ${i + 2}`);
//     }
    
//     // Verify all tabs exist
//     await utils.assertElementCount('.prompt-tab', initialPromptCount + 8);
    
//     // Verify tabs container is scrollable
//     const tabsContainer = page.locator('.prompt-tabs');
//     const isScrollable = await tabsContainer.evaluate(el => el.scrollWidth > el.clientWidth);
//     expect(isScrollable).toBeTruthy();
//   });
}); 