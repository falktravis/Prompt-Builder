/**
 * ComponentIcon component
 * Renders the appropriate icon based on component type with the correct styling
 */

import React from "react";
import { 
  UnorderedListOutlined, 
  UserOutlined, 
  BookOutlined, 
  FontSizeOutlined, 
  BgColorsOutlined 
} from "@ant-design/icons";

interface ComponentIconProps {
  componentType: "instruction" | "role" | "context" | "format" | "style";
}

const ComponentIcon: React.FC<ComponentIconProps> = ({ componentType }) => {
  switch (componentType) {
    case "instruction":
      return <UnorderedListOutlined className="instruction-icon" />;
    case "role":
      return <UserOutlined className="role-icon" />;
    case "context":
      return <BookOutlined className="context-icon" />;
    case "format":
      return <FontSizeOutlined className="format-icon" />;
    case "style":
      return <BgColorsOutlined className="style-icon" />;
    default:
      // TypeScript should prevent this case, but adding as a fallback
      return <UnorderedListOutlined className="instruction-icon" />;
  }
};

export default ComponentIcon;