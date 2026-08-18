import { useCallback, useEffect, useRef, useState } from 'react';
import { App, Button, Form, Input, Modal, Switch, Typography } from 'antd';
import { CheckCircleFilled, SendOutlined } from '@ant-design/icons';
import { gql, claimQ, sendOtpQ } from '../api/client';
import type { ClaimResult, OtpResult } from '../api/types';
import { useSession } from '../store/SessionContext';

interface ClaimModalProps {
  open: boolean;
  claimToken: string;
  prizeLabel: string;
  onClose: () => void;
  onClaimed: (result: ClaimResult) => void;
}

export default function ClaimModal({ open, claimToken, prizeLabel, onClose, onClaimed }: ClaimModalProps) {
  const { setPlayer, playerId, phone } = useSession();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimed, setClaimed] = useState<ClaimResult | null>(null);
  const [sentPhone, setSentPhone] = useState('');
  const devOtpRef = useRef<string | null>(null);
  const lastSentAt = useRef(0);

  const requestOtp = useCallback(async (p: string): Promise<string | null> => {
    if (Date.now() - lastSentAt.current < 1500) return devOtpRef.current;
    lastSentAt.current = Date.now();
    const d = await gql<{ sendOtp: OtpResult }>(sendOtpQ, { phone: p });
    const code = d.sendOtp.devOtp ?? null;
    devOtpRef.current = code;
    setOtpSent(true);
    setSentPhone(p);
    setDevOtp(code);
    return code;
  }, []);

  useEffect(() => {
    if (open) {
      setOtpSent(false);
      setDevOtp(null);
      setClaimed(null);
      form.setFieldsValue({ phone: phone || '' });
      if (phone?.trim() && !playerId) {
        requestOtp(phone).catch(() => {});
      }
    }
  }, [open, phone, playerId, form, requestOtp]);

  const doClaim = async () => {
    const { phone: p, otp, optIn } = await form.validateFields();
    setClaiming(true);
    try {
      const data = await gql<{ claimReward: ClaimResult }>(
        claimQ,
        playerId
          ? { claimToken, playerId, optIn: !!optIn }
          : { claimToken, phone: p, otp, optIn: !!optIn },
      );
      setClaimed(data.claimReward);
      setPlayer(data.claimReward.player.id, data.claimReward.player.phone);
      onClaimed(data.claimReward);
      message.success('Reward claimed 🎉');
    } catch (e: unknown) {
      const msg = (e as Error).message;
      if (/not requested|expired|invalid otp/i.test(msg)) {
        try {
          const code = await requestOtp(p);
          message.info(code ? `New code sent — enter ${code}` : 'New code sent — check the box above');
        } catch (e2: unknown) {
          message.error((e2 as Error).message);
        }
      } else {
        message.error(msg);
      }
    } finally {
      setClaiming(false);
    }
  };

  const code = claimed?.reward.snapshot.code;

  return (
    <Modal open={open} onCancel={onClose} footer={null} width={420} destroyOnHidden centered
      title={<span>🎯 Claim <span className="gold-text">{prizeLabel}</span></span>}>
      {claimed ? (
        <div className="result-pop" style={{ textAlign: 'center', padding: '18px 0 4px' }}>
          <div style={{ fontSize: 54, lineHeight: 1 }}>🎉</div>
          <Typography.Title level={4} style={{ margin: '14px 0 4px' }}>
            <CheckCircleFilled style={{ color: '#22c55e', marginRight: 8 }} />
            Claimed!
          </Typography.Title>
          <Typography.Text type="secondary">
            Rewards are valid for {claimed.reward.snapshot.validityDays} days.
          </Typography.Text>
          {code && (
            <div className="glass reward-card-code" style={{ margin: '16px auto 0', padding: '12px 18px', borderRadius: 12, fontSize: 20, color: '#ffd977' }}>
              {code}
            </div>
          )}
          <Button block type="primary" style={{ marginTop: 22 }} onClick={onClose}>Awesome</Button>
        </div>
      ) : (
        <Form form={form} layout="vertical" style={{ marginTop: 14 }}>
          {!playerId ? (
            <>
              <Form.Item name="phone" label="Phone number" rules={[{ required: true, message: 'Phone is required' }]}>
                <Input placeholder="01XXXXXXXXX" prefix="📱" style={{ fontFamily: 'monospace' }} />
              </Form.Item>
              {!otpSent ? (
                <Button block icon={<SendOutlined />} loading={sending}
                  onClick={async () => {
                    const { phone: p } = await form.validateFields(['phone']);
                    setSending(true);
                    try {
                      const code = await requestOtp(p);
                      message.success(code ? `OTP sent — your code: ${code}` : 'OTP sent');
                    } catch (e: unknown) {
                      message.error((e as Error).message);
                    } finally {
                      setSending(false);
                    }
                  }}>
                  Send OTP
                </Button>
              ) : (
                <div className="glass" style={{ padding: '10px 14px', borderRadius: 10, textAlign: 'center' }}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>Code sent to {sentPhone} — dev mode: your code</Typography.Text>
                  <div style={{ fontSize: 26, fontWeight: 800, color: '#ffd977', letterSpacing: 8, fontFamily: 'JetBrains Mono, monospace' }}>
                    {devOtp ?? '……'}
                  </div>
                  <Button type="link" size="small" loading={sending} onClick={async () => {
                    setSending(true);
                    try {
                      const code = await requestOtp(sentPhone);
                      message.info(`New code sent${code ? `: ${code}` : ''}`);
                    } catch (e: unknown) {
                      message.error((e as Error).message);
                    } finally {
                      setSending(false);
                    }
                  }}>
                    Re-send (instant in dev)
                  </Button>
                </div>
              )}
              <Form.Item name="otp" label="OTP code" style={{ marginTop: 16 }}
                rules={[
                  { required: true, message: 'OTP is required' },
                  { pattern: /^\d{6}$/, message: '6-digit code' },
                ]}>
                <Input placeholder="000000" maxLength={6} style={{ fontFamily: 'monospace', letterSpacing: 6, textAlign: 'center' }} />
              </Form.Item>
            </>
          ) : (
            <div className="glass" style={{ padding: '10px 14px', borderRadius: 10, marginBottom: 14 }}>
              <Typography.Text strong>📱 {phone || 'Signed in'}</Typography.Text>
              <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: '4px 0 0' }}>
                Signed in — claiming instantly, no OTP needed.
              </Typography.Paragraph>
            </div>
          )}
          <Form.Item name="optIn" label="Marketing opt-in" style={{ marginBottom: 6 }}>
            <Switch checkedChildren="Opted in" unCheckedChildren="No thanks" />
          </Form.Item>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 18 }}>
            {playerId
              ? 'Claiming adds this reward to your account — redeem it at checkout or swap for a different prize later.'
              : 'Claiming auto-creates your Walton account (OTP verified). New account = unlocked spin cycle + better odds.'}
          </Typography.Paragraph>
          <Button block type="primary" size="large" onClick={doClaim} loading={claiming} disabled={!otpSent && !playerId}>
            Claim reward
          </Button>
        </Form>
      )}
    </Modal>
  );
}