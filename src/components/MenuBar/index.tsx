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
    <div className="w-[50px] h-full bg-zinc-900 flex flex-col items-center relative">
      <button 
        className="bg-transparent border-none text-white text-xl cursor-pointer p-2 mt-2 rounded-md w-9 h-9 flex justify-center items-center transition-colors hover:bg-zinc-700" 
        title="Community Library" 
        onClick={openCommunityLibrary}
      >
        <AutoStoriesIcon className="w-5 h-5" />
      </button>

      {/* Profile Button and Menu */}
      <div className="mt-auto w-full flex flex-col items-center pb-2">
        <button 
          className="bg-transparent border-none text-white text-xl cursor-pointer p-2 mt-2 rounded-md w-9 h-9 flex justify-center items-center transition-colors hover:bg-zinc-700" 
          title="Settings" 
          onClick={openSettings}
        >
          <SettingsIcon className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};

export default MenuBar;
