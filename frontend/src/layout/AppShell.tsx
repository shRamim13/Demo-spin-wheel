import { useState } from 'react';
import { Layout, Menu, Typography } from 'antd';
import { GiftOutlined, CrownOutlined, DashboardOutlined } from '@ant-design/icons';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';

const { Sider, Header, Content } = Layout;

const items = [
  { key: '/', icon: <GiftOutlined />, label: 'Spin & Win' },
  { key: '/rewards', icon: <CrownOutlined />, label: 'My Rewards' },
  { key: '/admin', icon: <DashboardOutlined />, label: 'Admin' },
];

export default function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <div className="app-bg">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
      </div>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        width={220}
        style={{
          background: 'rgba(10, 16, 32, 0.72)',
          backdropFilter: 'blur(16px)',
          borderRight: '1px solid rgba(70, 90, 140, 0.25)',
          zIndex: 5,
        }}
      >
        <div style={{ padding: collapsed ? '16px 6px' : '18px 16px', color: '#fff' }}>
          <Typography.Title level={4} className="app-title" style={{ margin: 0, color: '#fff', whiteSpace: 'nowrap' }}>
            {collapsed ? '🎡' : <span className="gold-text">WALTON SPIN</span>}
          </Typography.Title>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[loc.pathname]}
          onClick={(e) => nav(e.key)}
          items={items}
          style={{ background: 'transparent', border: 'none' }}
        />
      </Sider>
      <Layout style={{ background: 'transparent' }}>
        <Header
          style={{
            background: 'rgba(10, 16, 32, 0.5)',
            backdropFilter: 'blur(14px)',
            borderBottom: '1px solid rgba(70, 90, 140, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingInline: 28,
            zIndex: 4,
          }}
        >
          <Typography.Text style={{ color: '#93a3c4', fontSize: 13 }}>
            Walton Plaza · <span className="gold-text" style={{ fontWeight: 600 }}>Spin & Win — Mega Sale</span>
          </Typography.Text>
          <Typography.Text style={{ color: '#4d5d80', fontSize: 12 }}>MVP demo</Typography.Text>
        </Header>
        <Content style={{ padding: 28, maxWidth: 1180, width: '100%', margin: '0 auto' }}>
          <div className="app-content page-fade">
            <Outlet />
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}