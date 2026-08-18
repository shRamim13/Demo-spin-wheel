import { useCallback, useEffect, useState } from 'react';
import {
  App, Button, Card, Col, Form, Input, InputNumber, Modal, Progress, Row, Select, Space, Switch, Table, Tag, Typography,
} from 'antd';
import { PoweroffOutlined, ReloadOutlined, TruckOutlined } from '@ant-design/icons';
import { activeCampaignQ, adminPrizesQ, adminRewardsQ, adminStatsQ, deliverQ, gql, pauseQ, upsertPrizeQ } from '../api/client';
import type { Campaign, Prize, Reward, Stats } from '../api/types';
import { snapshotLabel } from '../components/wheel';

export default function AdminPage() {
  const { message } = App.useApp();
  const [stats, setStats] = useState<Stats | null>(null);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [orders, setOrders] = useState<Reward[]>([]);
  const [editing, setEditing] = useState<Prize | null>(null);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [deliveringId, setDeliveringId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setSaving(true);
    try {
      const c = await gql<{ activeCampaign: Campaign }>(activeCampaignQ);
      setCampaign(c.activeCampaign);
      if (c.activeCampaign) {
        const [s, p, o] = await Promise.all([
          gql<{ adminStats: Stats }>(adminStatsQ),
          gql<{ adminPrizes: Prize[] }>(adminPrizesQ, { campaignId: c.activeCampaign.id }),
          gql<{ adminRewards: Reward[] }>(adminRewardsQ, { campaignId: c.activeCampaign.id, status: 'REDEEMED' }),
        ]);
        setStats(s.adminStats);
        setPrizes(p.adminPrizes);
        setOrders(o.adminRewards);
      }
    } catch (e: unknown) {
      message.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }, [message]);

  useEffect(() => { load(); }, [load]);

  const deliver = async (orderId: string) => {
    setDeliveringId(orderId);
    try {
      await gql<{ markOrderDelivered: boolean }>(deliverQ, { orderId, mode: 'DELIVERED' });
      message.success(`Order ${orderId} delivered — player cycle unlocked 🎉`);
      load(true);
    } catch (e: unknown) {
      message.error((e as Error).message);
    } finally {
      setDeliveringId(null);
    }
  };

  const toggleKill = async (checked: boolean) => {
    try {
      await gql(pauseQ, { kill: checked });
      message.success(checked ? 'Wheel disabled 🛑' : 'Wheel live again 🟢');
      load(true);
    } catch (e: unknown) {
      message.error((e as Error).message);
    }
  };

  const savePrize = async (values: Record<string, unknown>) => {
    if (!editing) return;
    setSaving(true);
    try {
      await gql(upsertPrizeQ, {
        input: {
          id: editing.id,
          campaignId: campaign!.id,
          name: values.name,
          type: values.type,
          value: values.value,
          maxDiscountCap: values.maxDiscountCap ?? 0,
          allowedCategories: values.allowedCategories ?? [],
          minOrderValue: values.minOrderValue ?? 0,
          odds: { guest: values.oddsGuest ?? 0, registered: values.oddsRegistered ?? 0 },
          stock: { total: values.stockTotal ?? 1, dailyCap: values.stockDailyCap ?? 0 },
          validityDays: values.validityDays ?? 7,
          active: !!values.active,
        },
      });
      message.success('Prize updated');
      setEditing(null);
      load(true);
    } catch (e: unknown) {
      message.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const budgetUsed = (campaign?.budget?.usedTakaToday ?? 0) / (campaign?.budget?.dailyCapTaka ?? 1) * 100;
  const ptsUsed = (campaign?.budget?.usedPointsToday ?? 0) / (campaign?.budget?.dailyPointsCap ?? 1) * 100;

  return (
    <Space direction="vertical" size={18} style={{ width: '100%' }}>
      <Card className="glass" title={`📊 Todays stats ${campaign?.killSwitch ? '(paused)' : ''}`}
        extra={<Button icon={<ReloadOutlined />} onClick={() => load()}>Refresh</Button>}>
        <Row gutter={[14, 14]}>
          <Stat label="Spins today" value={stats?.spinsToday} />
          <Stat label="Wins" value={stats?.winsToday} />
          <Stat label="Claims" value={stats?.claimsToday} />
          <Stat label="Redemptions" value={stats?.redemptionsToday} />
          <Stat label="Total players" value={stats?.totalPlayers} />
          <Stat label="Pending (prov+queued)" value={((stats?.provisionalPending ?? 0) + (stats?.queuedPending ?? 0))} />
        </Row>
        <Row gutter={[28, 28]} style={{ marginTop: 18 }}>
          <Col xs={24} md={12}>
            <Typography.Text strong>Budget (৳)</Typography.Text>
            <Progress percent={Math.min(budgetUsed, 100)} status={budgetUsed >= 100 ? 'exception' : 'active'}
              format={() => `৳${campaign?.budget?.usedTakaToday ?? 0} / ৳${campaign?.budget?.dailyCapTaka ?? 0}`} />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>Cap reached → campaign auto-pauses.</Typography.Text>
          </Col>
          <Col xs={24} md={12}>
            <Typography.Text strong>Budget (points)</Typography.Text>
            <Progress percent={Math.min(ptsUsed, 100)} status={ptsUsed >= 100 ? 'exception' : 'active'}
              format={() => `${campaign?.budget?.usedPointsToday ?? 0} / ${campaign?.budget?.dailyPointsCap ?? 0} pts`} />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>Cap reached → cash-prize claims fail.</Typography.Text>
          </Col>
        </Row>
      </Card>

      <Card className="glass" title={<Space><TruckOutlined style={{ color: '#f5a623' }} /> Orders awaiting delivery ({orders.length})</Space>}
        extra={<Tag color={orders.length ? 'orange' : 'green'}>{orders.length ? 'Action needed' : 'All delivered'}</Tag>}>
        {orders.length === 0 ? (
          <Typography.Text type="secondary">No redeemed orders waiting — when a customer checks out a reward, it shows up here.</Typography.Text>
        ) : (
          <Table
            rowKey="id"
            dataSource={orders}
            pagination={false}
            scroll={{ x: 700 }}
            columns={[
              {
                title: 'Prize', render: (_: unknown, r: Reward) => (
                  <Space>
                    <Typography.Text strong>{snapshotLabel(r.snapshot)}</Typography.Text>
                    <Tag>{r.snapshot.type.replaceAll('_', ' ')}</Tag>
                  </Space>
                ),
              },
              {
                title: 'Order ID', dataIndex: 'orderId', render: (v?: string) => <span className="mono gold-text">{v || '—'}</span>,
              },
              {
                title: 'Redeemed at', key: 'redeemedAt', render: (_: unknown, r: Reward) =>
                  r.redeemedAt ? new Date(r.redeemedAt).toLocaleString() : '—',
              },
              { title: 'Status', dataIndex: 'status', render: (v: string) => <Tag color="blue">{v}</Tag> },
              {
                title: '', render: (_: unknown, r: Reward) => (
                  <Button
                    type="primary"
                    size="small"
                    icon={<TruckOutlined />}
                    loading={deliveringId === r.id}
                    onClick={() => r.orderId && deliver(r.orderId)}
                  >
                    Mark delivered
                  </Button>
                ),
              },
            ]}
          />
        )}
      </Card>

      <Card className="glass" title="🎯 Campaign limits">
        <Row gutter={[16, 16]} align="middle">
          <Col xs={24} md={8}><Tag>{campaign?.limits.guestSpinsPerDay} guest spins/day</Tag></Col>
          <Col xs={24} md={8}><Tag>{campaign?.limits.userSpinsPerDay} registered spins/day</Tag></Col>
          <Col xs={24} md={8}><Tag>{(campaign?.limits.claimsPerDevicePerDay ?? 0)} claims/device · {campaign?.provisionalTtlHours ?? 0}h TTL</Tag></Col>
          <Col xs={24} md={8}><Tag>🖥️ {(campaign?.limits.deviceTotalSpinsPerDay ?? 0)} spins/device/day</Tag></Col>
          <Col xs={24} md={8}><Tag>{campaign?.provisionalTtlHours}h provisional expiry</Tag></Col>
          <Col xs={24} md={8}>
            <Space>
              <Typography.Text strong>Kill switch</Typography.Text>
              <Switch checked={!!campaign?.killSwitch} onChange={toggleKill}
                checkedChildren={<PoweroffOutlined />} unCheckedChildren={<PoweroffOutlined />} />
            </Space>
          </Col>
        </Row>
      </Card>

      <Card className="glass" title="🏆 Prize pool"
        extra={<Tag color="gold">{prizes.reduce((t, p) => t + (p.odds.guest || 0), 0).toFixed(2)} guest / {prizes.reduce((t, p) => t + (p.odds.registered || 0), 0).toFixed(2)} registered total odds</Tag>}>
        <Table
          rowKey="id"
          dataSource={prizes}
          pagination={false}
          scroll={{ x: 1000 }}
          columns={[
            { title: 'Name', dataIndex: 'name' },
            { title: 'Type', dataIndex: 'type', render: (t: string) => <Tag>{t.replaceAll('_', ' ')}</Tag> },
            { title: 'Points', dataIndex: ['pointsReward', 'points'], render: (v?: number) => v ?? '—' },
            { title: '৳ Value', dataIndex: ['fixedReward', 'amountTaka'], render: (v?: number) => (v ? `৳${v}` : '—') },
            { title: 'Min order', dataIndex: ['minOrderValue'], render: (v?: number) => (v ? `৳${v}` : '—') },
            { title: 'Stock left', dataIndex: ['stock', 'remaining'], render: (v?: number, r?: Prize) => (v != null ? `${v}/${r?.stock?.total ?? '∞'}` : '∞') },
            {
              title: 'Odds', render: (_: unknown, r: Prize) => (
                <Space size={4}>
                  <Tag color="blue">G {r.odds.guest ?? 0}</Tag>
                  <Tag color="gold">R {r.odds.registered ?? 0}</Tag>
                </Space>
              ),
            },
            { title: 'Active', dataIndex: 'active', render: (v: boolean) => (v ? <Tag color="green">Yes</Tag> : <Tag>No</Tag>) },
            {
              title: '', render: (_: unknown, r: Prize) => (
                <Button size="small" onClick={() => {
                  setEditing(r);
                  form.setFieldsValue({
                    name: r.name, type: r.type, value: r.value,
                    maxDiscountCap: r.maxDiscountCap, minOrderValue: r.minOrderValue,
                    allowedCategories: r.allowedCategories, validityDays: r.validityDays,
                    oddsGuest: r.odds.guest, oddsRegistered: r.odds.registered,
                    stockTotal: r.stock?.total, stockDailyCap: r.stock?.dailyCap,
                    active: r.active,
                  });
                }}>Edit</Button>
              ),
            },
          ]}
        />
      </Card>

      <Modal open={!!editing} onCancel={() => setEditing(null)} onOk={() => form.submit()} okText="Save" width={560}
        title="Edit prize">
        <Form form={form} onFinish={savePrize} layout="vertical">
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Name required' }]}><Input /></Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="type" label="Type" rules={[{ required: true, message: 'Type required' }]}>
                <Select options={['POINTS', 'FIXED_DISCOUNT', 'PERCENT_DISCOUNT', 'FREE_DELIVERY', 'GIFT'].map((t) => ({ value: t, label: t.replaceAll('_', ' ') }))} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="value" label="Value (pts / ৳)" rules={[{ required: true, message: 'Value required' }]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}><Form.Item name="maxDiscountCap" label="Max discount (৳)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={8}><Form.Item name="minOrderValue" label="Min order (৳)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Row gutter={12}>
            <Col span={8}><Form.Item name="oddsGuest" label="Guest odds" rules={[{ required: true, message: 'Required' }]}><InputNumber min={0} max={1} step={0.01} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={8}><Form.Item name="oddsRegistered" label="Registered odds" rules={[{ required: true, message: 'Required' }]}><InputNumber min={0} max={1} step={0.01} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={8}>
              <Form.Item name="validityDays" label="Validity (days)"><InputNumber min={1} style={{ width: '100%' }} /></Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={8}><Form.Item name="stockTotal" label="Stock (total)"><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={8}><Form.Item name="stockDailyCap" label="Stock daily cap"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={8}><Form.Item name="active" label="Active" valuePropName="checked"><Switch /></Form.Item></Col>
          </Row>
        </Form>
      </Modal>

      {saving && <Typography.Text type="secondary">Syncing…</Typography.Text>}
      {campaign?.budget?.dailyCapTaka && (
        <Typography.Paragraph type="secondary" style={{ fontSize: 12, textAlign: 'center' }}>
          Backend: {import.meta.env.VITE_API_URL ?? '/graphql'} · Budget reset & reward sweeps run daily at midnight.
        </Typography.Paragraph>
      )}
    </Space>
  );
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <Col xs={12} md={4}>
      <div className="glass stat-card">
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{label}</Typography.Text>
        <div style={{ fontSize: 26, fontWeight: 800, color: '#f5a623', lineHeight: 1.2 }}>
          {value ?? '—'}
        </div>
      </div>
    </Col>
  );
}