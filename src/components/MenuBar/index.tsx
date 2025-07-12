/**
 * MenuBar component
 * Provides a vertical bar with icon buttons for various actions.
 */
import React from 'react';
import { Button } from 'antd';
import { SettingOutlined, BookOutlined } from '@ant-design/icons';
import './MenuBar.css';

interface MenuBarProps {
  openSettings: () => void;
  openCommunityLibrary: () => void;
}

const MenuBar: React.FC<MenuBarProps> = ({ openSettings, openCommunityLibrary }) => {

  return (
    <div className="w-[50px] h-full bg-zinc-900 flex flex-col items-center relative">
      <Button 
        type="text"
        icon={<BookOutlined />}
        className="bg-transparent border-none text-white text-xl cursor-pointer p-2 mt-2 rounded-md w-9 h-9 flex justify-center items-center transition-colors hover:bg-zinc-700" 
        title="Community Library" 
        onClick={openCommunityLibrary}
      />

      {/* Profile Button and Menu */}
      <div className="mt-auto w-full flex flex-col items-center pb-2">
        <Button 
          type="text"
          icon={<SettingOutlined />}
          className="bg-transparent border-none text-white text-xl cursor-pointer p-2 mt-2 rounded-md w-9 h-9 flex justify-center items-center transition-colors hover:bg-zinc-700" 
          title="Settings" 
          onClick={openSettings}
        />
      </div>
    </div>
  );
};

export default MenuBar;
