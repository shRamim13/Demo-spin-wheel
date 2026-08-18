import type { ThemeConfig } from 'antd';

export const theme: ThemeConfig = {
  token: {
    colorPrimary: '#f5a623',
    colorInfo: '#38bdf8',
    colorBgBase: '#070b16',
    colorBgContainer: '#0d1424',
    colorBgElevated: '#111a30',
    colorBorder: '#1e2a45',
    colorText: '#e8edf7',
    colorTextSecondary: '#93a3c4',
    borderRadius: 12,
    fontFamily:
      "'Poppins', ui-sans-serif, system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    controlHeight: 40,
  },
  components: {
    Button: {
      fontWeight: 600,
      borderRadius: 10,
    },
    Card: {
      borderRadiusLG: 16,
      colorBgContainer: 'rgba(17, 26, 48, 0.78)',
    },
    Modal: {
      borderRadiusLG: 18,
    },
    Menu: {
      itemBorderRadius: 10,
    },
  },
};