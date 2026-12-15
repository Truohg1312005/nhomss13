import { theme as antdTheme } from "antd";

// Giao diện chung: xanh doanh nghiệp (navy), có chế độ sáng và tối.
export const NAVY = "#0b2a4a";
export const PRIMARY = "#1456a0";

const base = {
  fontFamily: "'Segoe UI', 'Inter', system-ui, -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif",
  fontSize: 14,
  borderRadius: 8,
  controlHeight: 36,
};

export const lightTheme = {
  token: {
    ...base,
    colorPrimary: PRIMARY, colorInfo: PRIMARY,
    colorSuccess: "#2e8b57", colorWarning: "#d98a00", colorError: "#c9372c",
    colorBgLayout: "#f3f5f9", colorTextBase: "#1f2937",
    boxShadowTertiary: "0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)",
  },
  components: {
    Layout: { headerBg: "#ffffff", siderBg: NAVY, headerHeight: 64, headerPadding: "0 24px" },
    Menu: {
      darkItemBg: NAVY, darkSubMenuItemBg: NAVY, darkItemColor: "rgba(255,255,255,.72)",
      darkItemHoverColor: "#ffffff", darkItemHoverBg: "rgba(255,255,255,.08)",
      darkItemSelectedBg: PRIMARY, darkItemSelectedColor: "#ffffff",
      darkGroupTitleColor: "rgba(255,255,255,.45)", itemHeight: 42, itemMarginInline: 10, itemBorderRadius: 8,
    },
    Card: { headerFontSize: 16, headerHeight: 52 },
    Table: { headerBg: "#eef2f8", headerColor: "#1f2a44", rowHoverBg: "#f6f9fe", borderColor: "#e6ebf3" },
    Button: { fontWeight: 500 },
  },
};

export const darkTheme = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    ...base,
    colorPrimary: "#3b82d6", colorInfo: "#3b82d6",
    colorBgBase: "#0f1626", colorBgLayout: "#0b1220", colorBgContainer: "#141d31", colorBgElevated: "#1a2540",
  },
  components: {
    Layout: { headerBg: "#141d31", siderBg: "#08182c", headerHeight: 64, headerPadding: "0 24px" },
    Menu: {
      darkItemBg: "#08182c", darkSubMenuItemBg: "#08182c", darkItemColor: "rgba(255,255,255,.72)",
      darkItemHoverColor: "#ffffff", darkItemHoverBg: "rgba(255,255,255,.08)",
      darkItemSelectedBg: "#2563a8", darkItemSelectedColor: "#ffffff",
      darkGroupTitleColor: "rgba(255,255,255,.45)", itemHeight: 42, itemMarginInline: 10, itemBorderRadius: 8,
    },
    Card: { headerFontSize: 16, headerHeight: 52 },
    Table: { headerBg: "#1b2740", rowHoverBg: "#18233b", borderColor: "#26334d" },
    Button: { fontWeight: 500 },
  },
};
