import { useCallback, useEffect, useState } from 'react';
import {
  Alert, App, Button, Card, Col, Empty, Form, Input, InputNumber, Modal, Row, Segmented, Select, Space, Spin, Table, Tag, Typography,
} from 'antd';
import {
  CopyOutlined, PhoneOutlined, ReloadOutlined, ShoppingCartOutlined, GiftFilled, TruckOutlined,
} from '@ant-design/icons';
import { deliverQ, gql, myRewardsQ, redeemQ, validateQ } from '../api/client';
import type { Reward, ValidateResult } from '../api/types';
import { prizeIcon, snapshotLabel } from '../components/wheel';
import ClaimModal from '../components/ClaimModal';
import { useSession } from '../store/SessionContext';

const statusColor: Record<string, string> = {
  PROVISIONAL: 'orange',
  CLAIMED: 'blue',
  QUEUED: 'purple',
  EXPIRED: 'red',
  REVOKED: 'red',
  DELIVERED: 'green',
};

export default function RewardsPage() {
  const { message } = App.useApp();
  const { playerId } = useSession();
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [loading, setLoading] = useState(false);
  const [claimTarget, setClaimTarget] = useState<Reward | null>(null);
  const [redeemTarget, setRedeemTarget] = useState<Reward | null>(null);
  const [acting, setActing] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!playerId) {
      setRewards([]);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const d = await gql<{ myRewards: Reward[] }>(myRewardsQ, { playerId });
      setRewards(d.myRewards);
    } catch (e: unknown) {
      message.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [message, playerId]);

  useEffect(() => { load(); }, [load]);

  const copy = (code: string) => {
    navigator.clipboard?.writeText(code);
    message.success('Copied!');
  };

  const redeem = async (values: { orderId: string; items: { categoryId: string; name: string; price: number; quantity: number }[]; paymentMethod: string }) => {
    if (!redeemTarget) return;
    setActing(true);
    try {
      const cart = values.items.map(({ categoryId, price, quantity }) => ({ categoryId, price, quantity }));
      const v = await gql<{ validateReward: ValidateResult }>(validateQ, { rewardId: redeemTarget.id, cartItems: cart });
      if (!v.validateReward.valid) throw new Error(v.validateReward.reason || 'Reward not applicable to this cart');
      await gql<{ redeemReward: Reward }>(redeemQ, {
        rewardId: redeemTarget.id,
        orderId: values.orderId,
        paymentMethod: values.paymentMethod,
      });
      message.success(`Paid via ${values.paymentMethod === 'PAYPAY' ? 'PayPay' : values.paymentMethod} — you saved ৳${v.validateReward.discount.toFixed(2)}!`);
      if (values.paymentMethod === 'PAYPAY') message.info('Wheel locked — unlocks when admin marks the order delivered 🚚');
      setRedeemTarget(null);
      load(true);
    } catch (e: unknown) {
      message.error((e as Error).message);
    } finally {
      setActing(false);
    }
  };

  const deliver = async (reward: Reward) => {
    setActing(true);
    try {
      const orderId = `WEB-${Date.now()}`;
      const cart = [{ categoryId: 'electronics', price: 50000, quantity: 1 }];
      const v = await gql<{ validateReward: ValidateResult }>(validateQ, { rewardId: reward.id, cartItems: cart });
      if (!v.validateReward.valid) throw new Error(v.validateReward.reason || 'validation failed');
      await gql<{ redeemReward: Reward }>(redeemQ, { rewardId: reward.id, orderId });
      await gql<{ markOrderDelivered: boolean }>(deliverQ, { orderId, mode: 'DELIVERED' });
      message.success('Order delivered — cycle OPEN again, queued reward claimable 🎉');
      load(true);
    } catch (e: unknown) {
      message.error((e as Error).message);
    } finally {
      setActing(false);
    }
  };

  const columns = [
    {
      title: 'Prize', key: 'prize', render: (_: unknown, r: Reward) => (
        <Space>
          <span style={{ fontSize: 22 }}>{prizeIcon(r.snapshot.type)}</span>
          <div>
            <Typography.Text strong>{snapshotLabel(r.snapshot)}</Typography.Text>
            <br />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.snapshot.type.replaceAll('_', ' ')}</Typography.Text>
          </div>
        </Space>
      ),
    },
    {
      title: 'Value', key: 'value', render: (_: unknown, r: Reward) => (
        <Typography.Text strong className="gold-text">
          {r.snapshot.points ? `${r.snapshot.points} pts` : r.snapshot.value ? `৳${r.snapshot.value}` : '—'}
        </Typography.Text>
      ),
    },
    {
      title: 'Status', key: 'status', render: (_: unknown, r: Reward) => <Tag color={statusColor[r.status] || 'default'}>{r.status}</Tag>,
    },
    {
      title: 'Expires', key: 'exp', render: (_: unknown, r: Reward) =>
        r.validityExpiresAt ? <span className="mono">{r.validityExpiresAt.slice(0, 10)}</span> : '—',
    },
    {
      title: 'Reward code', key: 'code', render: (_: unknown, r: Reward) => r.snapshot.code ? (
        <Space>
          <span className="mono gold-text">{r.snapshot.code}</span>
          <Button type="text" icon={<CopyOutlined />} onClick={() => copy(r.snapshot.code!)} />
        </Space>
      ) : '—',
    },
    {
      title: 'Action', key: 'act', render: (_: unknown, r: Reward) => (
        <Space wrap>
          {r.status === 'PROVISIONAL' && (
            <Button type="primary" size="small" icon={<PhoneOutlined />} onClick={() => setClaimTarget(r)}>Claim</Button>
          )}
          {r.status === 'CLAIMED' && (
            <>
              <Button size="small" icon={<ShoppingCartOutlined />} onClick={() => setRedeemTarget(r)}>Redeem at checkout</Button>
              <Button size="small" icon={<TruckOutlined />} loading={acting} onClick={() => deliver(r)}>Quick deliver</Button>
            </>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Spin spinning={loading}>
      <Card className="glass" title={<Space><GiftFilled style={{ color: '#f5a623' }} /> My rewards</Space>}
        extra={<Button icon={<ReloadOutlined />} onClick={() => load()}>Refresh</Button>}>
        {!playerId ? (
          <Empty description="Register by claiming a reward — spin the wheel first!" />
        ) : rewards.length === 0 ? (
          <Empty description="No rewards yet — spin the wheel!" />
        ) : (
          <Table rowKey="id" dataSource={rewards} columns={columns} pagination={false} scroll={{ x: 900 }} />
        )}
      </Card>

      <ClaimModal
        open={!!claimTarget}
        claimToken={claimTarget?.claimToken ?? ''}
        prizeLabel={claimTarget ? snapshotLabel(claimTarget.snapshot) : ''}
        onClose={() => setClaimTarget(null)}
        onClaimed={() => load(true)}
      />

      <RedeemModal reward={redeemTarget} acting={acting} onCancel={() => setRedeemTarget(null)} onSubmit={redeem} />
    </Spin>
  );
}

function RedeemModal({ reward, acting, onCancel, onSubmit }: {
  reward: Reward | null;
  acting: boolean;
  onCancel: () => void;
  onSubmit: (values: { orderId: string; items: { categoryId: string; name: string; price: number; quantity: number }[]; paymentMethod: string }) => void;
}) {
  const { message } = App.useApp();
  const [items, setItems] = useState([
    { categoryId: 'electronics', name: 'Acme Smart TV 43″', price: 50000, quantity: 1 },
  ]);
  const [preview, setPreview] = useState<ValidateResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('PAYPAY');

  useEffect(() => {
    setPreview(null);
    setOrderId(`WEB-${Date.now()}`);
  }, [reward]);

  const check = async () => {
    if (!reward) return;
    setChecking(true);
    try {
      const cart = items.map(({ categoryId, price, quantity }) => ({ categoryId, price, quantity }));
      const d = await gql<{ validateReward: ValidateResult }>(validateQ, { rewardId: reward.id, cartItems: cart });
      setPreview(d.validateReward);
      if (!d.validateReward.valid) message.warning(d.validateReward.reason || 'Not applicable to this cart');
    } catch (e: unknown) {
      message.error((e as Error).message);
    } finally {
      setChecking(false);
    }
  };

  const submit = () => {
    if (!orderId.trim()) {
      message.warning('Enter an order ID');
      return;
    }
    onSubmit({ orderId: orderId.trim(), items, paymentMethod });
  };

  const valid = preview?.valid;

  return (
    <Modal open={!!reward} onCancel={onCancel} footer={null} width={540} title="Checkout — redeem reward" destroyOnHidden>
      {reward?.snapshot.code && (
        <div className="glass" style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', borderRadius: 12, marginBottom: 14 }}>
          <div style={{ fontSize: 28 }}>🏷️</div>
          <div style={{ flex: 1 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>Your reward code (show at checkout)</Typography.Text>
            <div className="mono gold-text" style={{ fontSize: 22, fontWeight: 700, letterSpacing: 3 }}>{reward.snapshot.code}</div>
          </div>
          <Button icon={<CopyOutlined />} onClick={() => { navigator.clipboard?.writeText(reward.snapshot.code!); message.success('Code copied'); }}>Copy</Button>
        </div>
      )}
      <Typography.Paragraph type="secondary">
        Build a demo cart, validate the discount, pick a payment method, then confirm the order. Order placed → wheel locks until delivery.
      </Typography.Paragraph>
      <Space direction="vertical" style={{ width: '100%' }} size={12}>
        <Space wrap>
          <Select
            value={items[0].categoryId}
            onChange={(v) => setItems([{ ...items[0], categoryId: v }])}
            style={{ width: 130 }}
            options={[
              { value: 'electronics', label: 'Electronics' },
              { value: 'mobile', label: 'Mobile' },
              { value: 'appliances', label: 'Appliances' },
              { value: 'fashion', label: 'Fashion' },
            ]}
          />
          <Input value={items[0].name} onChange={(e) => setItems([{ ...items[0], name: e.target.value }])} style={{ width: 170 }} />
          <InputNumber value={items[0].price} onChange={(v) => setItems([{ ...items[0], price: v ?? 0 }])} prefix="৳" style={{ width: 120 }} />
          <InputNumber value={items[0].quantity} min={1} onChange={(v) => setItems([{ ...items[0], quantity: v ?? 1 }])} style={{ width: 70 }} />
        </Space>
        <Button icon={<GiftFilled />} onClick={check} loading={checking} block>Validate reward</Button>
        {preview && (
          <Alert
            type={valid ? 'success' : 'warning'}
            showIcon
            message={valid ? 'Applies to this cart' : (preview.reason || 'Not applicable')}
            description={valid && (
              <div style={{ display: 'grid', gap: 4, fontSize: 13 }}>
                <Row><Col span={14}>Subtotal</Col><Col span={10} style={{ textAlign: 'right' }}>৳{preview.subtotal.toFixed(2)}</Col></Row>
                <Row><Col span={14}>Discount</Col><Col span={10} style={{ textAlign: 'right', color: '#22c55e' }}>−৳{preview.discount.toFixed(2)}</Col></Row>
                <Row><Col span={14}>Final total</Col><Col span={10} style={{ textAlign: 'right', fontWeight: 700 }}>৳{preview.finalTotal.toFixed(2)}</Col></Row>
                {preview.pointsToCredit > 0 && (
                  <Row><Col span={14}>Points credited</Col><Col span={10} style={{ textAlign: 'right', color: '#f5a623' }}>+{preview.pointsToCredit} pts</Col></Row>
                )}
              </div>
            )}
          />
        )}
        <div>
          <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>Payment method</Typography.Text>
          <Segmented
            block
            size="large"
            value={paymentMethod}
            onChange={(v) => setPaymentMethod(v as string)}
            options={[
              { label: <span>💳 PayPay <Tag color="gold" style={{ marginLeft: 6 }}>own it</Tag></span>, value: 'PAYPAY' },
              { label: 'Cash on Delivery', value: 'CASH' },
              { label: 'Card', value: 'CARD' },
            ]}
          />
        </div>
        <Form layout="vertical" onFinish={submit}>
          <Form.Item label="Order ID" required>
            <Input
              placeholder="e.g. WEB-000123"
              className="mono"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
            />
          </Form.Item>
          <Button type="primary" htmlType="submit" block size="large" loading={acting}>
            {paymentMethod === 'PAYPAY' ? 'Pay with PayPay & place order' : `Pay ${paymentMethod === 'CASH' ? 'cash on delivery' : 'by card'} & place order`}
          </Button>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, textAlign: 'center', marginBottom: 0 }}>
            PayPay demo = instant success. Paid orders are locked for delivery.
          </Typography.Paragraph>
        </Form>
      </Space>
    </Modal>
  );
}