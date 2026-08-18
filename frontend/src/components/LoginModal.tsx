import { useCallback, useEffect, useRef, useState } from 'react';
import { App, Button, Form, Input, Modal, Typography } from 'antd';
import { MobileOutlined, SendOutlined, UserAddOutlined } from '@ant-design/icons';
import { gql, loginQ, sendOtpQ } from '../api/client';
import type { AuthResult, OtpResult } from '../api/types';
import { useSession } from '../store/SessionContext';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onLoggedIn: (auth: AuthResult) => void;
}

export default function LoginModal({ open, onClose, onLoggedIn }: LoginModalProps) {
  const { message } = App.useApp();
  const { setPlayer, phone } = useSession();
  const [form] = Form.useForm();
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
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
      form.setFieldsValue({ phone: phone || '' });
      if (phone?.trim()) {
        requestOtp(phone).catch(() => {});
      }
    }
  }, [open, phone, form, requestOtp]);

  const doLogin = async () => {
    const { phone: p, otp } = await form.validateFields();
    setLoggingIn(true);
    try {
      const d = await gql<{ phoneLogin: AuthResult }>(loginQ, { phone: p, otp });
      setPlayer(d.phoneLogin.player.id, d.phoneLogin.player.phone);
      message.success(d.phoneLogin.message || 'Signed in');
      onLoggedIn(d.phoneLogin);
      onClose();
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
      setLoggingIn(false);
    }
  };

  return (
    <Modal open={open} onCancel={onClose} footer={null} width={400} centered destroyOnHidden
      title={<span><UserAddOutlined style={{ color: '#f5a623', marginRight: 8 }} />Sign in with phone</span>}>
      <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
        Your phone number is your account — OTP-verified, unique profile, better odds, 5 spins/day instead of 10.
      </Typography.Paragraph>
      <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
        <Form.Item name="phone" label="Phone number" rules={[{ required: true, message: 'Phone is required' }]}>
          <Input placeholder="01XXXXXXXXX" prefix={<MobileOutlined />} style={{ fontFamily: 'monospace' }} />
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
        <Form.Item name="otp" label="OTP code" style={{ marginTop: 14 }}
          rules={[
            { required: true, message: 'OTP is required' },
            { pattern: /^\d{6}$/, message: '6-digit code' },
          ]}>
          <Input placeholder="000000" maxLength={6} style={{ fontFamily: 'monospace', letterSpacing: 6, textAlign: 'center' }} />
        </Form.Item>
        <Button block type="primary" size="large" onClick={doLogin} loading={loggingIn} disabled={!otpSent}>
          Sign in — unlock now
        </Button>
      </Form>
    </Modal>
  );
}