/**
 * MenuBar component
 * Provides a vertical bar with icon buttons for various actions.
 */
import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image'; // Import next/image
import './MenuBar.scss';

import SettingsIcon from "@mui/icons-material/Settings";
import AutoStoriesIcon from '@mui/icons-material/AutoStories';

interface MenuBarProps {
  openSettings: () => void;
  openCommunityLibrary: () => void;
}

const MenuBar: React.FC<MenuBarProps> = ({ openSettings, openCommunityLibrary }) => {

  return (
    <div id="menu-bar">
      <button className="menu-button" title="Community Library" onClick={openCommunityLibrary}>
        <AutoStoriesIcon fontSize="inherit" />
      </button>

      {/* Profile Button and Menu */}
      <div className="profile-section">
        <button className="menu-button" title="Settings" onClick={openSettings}>
            <SettingsIcon fontSize="inherit" />
        </button>
      </div>
    </div>
  );
};

export default MenuBar;
