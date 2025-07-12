import { test, expect } from '@playwright/test';
import { PromptBuilderTestUtils } from './helpers/test-utils';

test.describe('App Loading', () => {
  test('should load the app and show initial state', async ({ page }) => {
    const utils = new PromptBuilderTestUtils(page);
    
    // Navigate to the app
    await page.goto('/');
    
    // Wait for the app to fully load
    await utils.waitForAppToLoad();
    
    // Check that the main layout is visible
    await utils.assertVisible('#side-bar');
    await utils.assertVisible('#content');
    
    // Check that the sidebar contains the Library header
    await utils.assertContainsText('#side-bar header', 'Library');
    
    // Check that the prompt editor shows empty state or has a default prompt
    await utils.assertVisible('#content');
    
    // Check that file controls are present in sidebar
    await utils.assertVisible('.file-controls');
    await utils.assertVisible('button:has-text("Load")');
    await utils.assertVisible('button:has-text("Save")');
  });

  test('should have proper page title', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Prompt Composer/);
  });

  test('should show prompt editor interface', async ({ page }) => {
    const utils = new PromptBuilderTestUtils(page);
    
    await page.goto('/');
    await utils.waitForAppToLoad();
    
    // Should show the prompt editor interface
    //await utils.assertVisible('.prompt-main-title-container');
    // await utils.assertVisible('.sections-container');
    // await utils.assertVisible('.action-bar-container');
    
    // Should have action buttons
    await utils.assertVisible('button:has-text("Create Prompt")');
    // await utils.assertVisible('button:has-text("New Section")');
  });

  test('should show proper responsive layout', async ({ page }) => {
    const utils = new PromptBuilderTestUtils(page);
    
    await page.goto('/');
    await utils.waitForAppToLoad();
    
    // Test desktop layout
    await page.setViewportSize({ width: 1200, height: 800 });
    await utils.assertVisible('#side-bar');
    await utils.assertVisible('#content');
    
    // Test mobile layout
    await page.setViewportSize({ width: 768, height: 600 });
    await utils.assertVisible('#side-bar');
    await utils.assertVisible('#content');
  });

  test('should handle theme properly', async ({ page }) => {
    const utils = new PromptBuilderTestUtils(page);
    
    await page.goto('/');
    await utils.waitForAppToLoad();
    
    // Check that theme is applied to document
    const themeAttribute = await page.getAttribute('html', 'data-theme');
    expect(themeAttribute).toBeTruthy();
  });
}); 