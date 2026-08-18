import { useEffect, useState } from 'react';
import { App, Button, Card, Col, Result, Row, Tag, Typography } from 'antd';
import {
  FireFilled, GiftFilled, LockFilled, CrownOutlined, UserAddOutlined, LogoutOutlined,
  RightOutlined, SwapOutlined, ReloadOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { activeCampaignQ, adminPrizesQ, declineSwapQ, gql, meQ, spinQ } from '../api/client';
import type { Campaign, Prize, SpinResult } from '../api/types';
import { useSession } from '../store/SessionContext';
import Wheel from '../components/Wheel';
import { useWheelSegments, prizeIcon } from '../components/wheel';
import ClaimModal from '../components/ClaimModal';
import LoginModal from '../components/LoginModal';

type CycleState = 'OPEN' | 'HOLDING' | 'LOCKED';

export default function WheelPage() {
  const { deviceHash, fingerprint, playerId, phone, setPlayer, logout } = useSession();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<SpinResult | null>(null);
  const [claimOpen, setClaimOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [cycle, setCycle] = useState<CycleState>('OPEN');
  const [restoring, setRestoring] = useState(false);

  const identity: 'GUEST' | 'REGISTERED' = playerId ? 'REGISTERED' : 'GUEST';
  const segments = useWheelSegments(prizes, identity);

  useEffect(() => {
    (async () => {
      try {
        const c = await gql<{ activeCampaign: Campaign }>(activeCampaignQ);
        setCampaign(c.activeCampaign);
        if (c.activeCampaign) {
          const pp = await gql<{ adminPrizes: Prize[] }>(adminPrizesQ, { campaignId: c.activeCampaign.id });
          setPrizes(pp.adminPrizes);
        }
      } catch {
        message.error('Could not load campaign');
      }
    })();
  }, [message]);

  useEffect(() => {
    if (!playerId) {
      setCycle('OPEN');
      setRestoring(false);
      return;
    }
    setRestoring(true);
    gql<{ me: { id: string; phone: string; cycle: { state: CycleState } } | null }>(meQ, { playerId })
      .then((d) => {
        if (!d.me) {
          logout();
          return;
        }
        setCycle(d.me.cycle.state);
        setPlayer(d.me.id, d.me.phone || phone || '');
      })
      .catch(() => logout())
      .finally(() => setRestoring(false));
  }, [playerId, logout, setPlayer, phone]);

  const locked = cycle === 'LOCKED';

  const spin = async () => {
    if (spinning || locked || restoring) return;
    if (!campaign) return;
    if (campaign.killSwitch) {
      message.warning('The wheel is currently stopped by admin 🛑');
      return;
    }
    setResult(null);
    setSpinning(true);
    try {
      const data = await gql<{ spinWheel: SpinResult }>(spinQ, {
        deviceHash,
        fingerprint,
        playerId: identity === 'REGISTERED' ? playerId : undefined,
      });
      const sw = data.spinWheel;
      setRemaining(sw.spinsRemainingToday);

      const step = 360 / segments.length;
      const idx = sw.prizeName ? segments.findIndex((s) => s.prize?.name === sw.prizeName) : -1;
      const land = idx >= 0
        ? 360 * 7 + 360 - ((idx + 0.5) * step)
        : 360 * 7 + 360 - (step * 0.75);
      setRotation((prev) => prev + land);

      window.setTimeout(() => {
        setResult(sw);
        setSpinning(false);
      }, 4400);
    } catch (e: unknown) {
      setSpinning(false);
      message.error((e as Error).message);
    }
  };

  const limitFor = identity === 'GUEST' ? campaign?.limits.guestSpinsPerDay : campaign?.limits.userSpinsPerDay;

  return (
    <Row gutter={[28, 28]} align="middle">
      <Col xs={24} lg={13} style={{ textAlign: 'center' }}>
        <Typography.Title className="app-title" level={1} style={{ color: '#fff', marginBottom: 6 }}>
          Spin it. <span className="gold-text">Win it.</span>
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ fontSize: 15, maxWidth: 460, margin: '0 auto 22px' }}>
          {identity === 'GUEST'
            ? 'Free spins as guest — win points instantly. Claim with your phone to unlock gifts, coupons & free delivery.'
            : `Welcome back! Playing as ${phone || 'registered user'} — better odds: ${prizes.filter((p) => p.odds.registered > 0).length} prize types in your pool.`}
        </Typography.Paragraph>

        {identity === 'GUEST' ? (
          <div style={{ marginBottom: 22 }}>
            <Button type="primary" icon={<UserAddOutlined />} onClick={() => setLoginOpen(true)}>
              Sign in — better odds for registered users
            </Button>
          </div>
        ) : (
          <div className="glass" style={{ display: 'inline-flex', alignItems: 'center', gap: 14, padding: '8px 16px', borderRadius: 999, marginBottom: 22 }}>
            <CrownOutlined style={{ color: '#f5a623' }} />
            <Typography.Text strong className="mono">{phone}</Typography.Text>
            <Tag color={locked ? 'red' : cycle === 'HOLDING' ? 'blue' : 'green'}>
              {locked ? '🔒 Locked until delivery' : cycle === 'HOLDING' ? '1 active reward' : 'Open'}
            </Tag>
            <Button size="small" icon={<LogoutOutlined />} onClick={() => { logout(); message.info('Signed out — back to guest'); }}>
              Logout
            </Button>
          </div>
        )}

        {locked && (
          <Card className="glass" style={{ maxWidth: 460, margin: '0 auto 24px', borderColor: 'rgba(248,113,113,.4)' }}>
            <Result
              status="warning"
              title="Wheel locked — order placed"
              subTitle="Your order is paid and locked. Once the admin marks it delivered your wheel unlocks automatically."
              extra={
                <Button type="primary" onClick={() => navigate('/rewards')}>
                  View my rewards <RightOutlined />
                </Button>
              }
            />
          </Card>
        )}

        <Wheel segments={segments} rotation={rotation} />

        <div style={{ marginTop: 34 }}>
          <Button
            size="large"
            type="primary"
            disabled={spinning || !campaign || locked}
            onClick={spin}
            className="glow-btn spin-pulse"
            style={{ minWidth: 240, height: 54, fontSize: 17 }}
          >
            {locked ? <><LockFilled /> LOCKED — AFTER DELIVERY</> : spinning ? 'Spinning…' : <><FireFilled /> SPIN THE WHEEL</>}
          </Button>
          <div style={{ marginTop: 16, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <span className="quota-chip">🎡 {identity === 'GUEST' ? 'Guest' : 'Registered'}: {spinning ? '…' : remaining}/{limitFor ?? '?'} today</span>
            <span className="quota-chip">🖥️ Device: 40/day cap</span>
            {campaign && identity === 'GUEST' && (
              <span className="quota-chip">🎲 Unclaimed win: {result?.reward?.status === 'PROVISIONAL' ? 'yes — play more replaces it' : 'none'}</span>
            )}
            {campaign?.killSwitch && <span className="quota-chip" style={{ color: '#fca5a5', borderColor: 'rgba(248,113,113,.4)' }}><LockFilled /> Paused by admin</span>}
          </div>
        </div>
      </Col>

      <Col xs={24} lg={11}>
        <Card className="glass" title={<span>🎁 Prize pool</span>} style={{ marginBottom: 22 }}>
          <div style={{ display: 'grid', gap: 10 }}>
            {segments.map((s, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 22 }}>{s.short}</span>
                <Typography.Text strong>{s.label}</Typography.Text>
                <span style={{ flex: 1 }} />
                {s.prize && (
                  <Tag color={s.prize.type === 'GIFT' || s.prize.type.includes('DISCOUNT') || s.prize.type === 'FREE_DELIVERY' ? 'gold' : 'blue'}>
                    {s.prize.type.replaceAll('_', ' ')}
                  </Tag>
                )}
              </div>
            ))}
          </div>
        </Card>
        <Card className="glass" title="How it works">
          <ol style={{ margin: 0, paddingLeft: 20, color: '#b9c6e2', lineHeight: 2.1 }}>
            <li>Spin as <b>guest</b> — 10 free spins/day per device.</li>
            <li>Win = <Tag color="orange">PROVISIONAL</Tag> — <b>Take it</b> or <b>Play more</b> (a new win replaces the old one).</li>
            <li>Claim with <b>phone + OTP</b> (guest) or <b>instantly</b> when signed in → registered account: 5 spins/day, better odds, personal profile.</li>
            <li>Redeem at checkout — pay with <b className="gold-text">PayPay</b>, order locks the wheel.</li>
            <li>Admin marks <b>delivered</b> → wheel unlocks, spin again. Points never drive cart negative.</li>
          </ol>
        </Card>
      </Col>

      <ClaimModal
        open={claimOpen}
        claimToken={result?.reward?.claimToken ?? ''}
        prizeLabel={result?.prizeName ?? ''}
        onClose={() => setClaimOpen(false)}
        onClaimed={(res) => {
          setPlayer(res.player.id, res.player.phone);
          setCycle('HOLDING');
          setResult(null);
        }}
      />

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onLoggedIn={(auth) => {
          setPlayer(auth.player.id, auth.player.phone);
          setCycle(auth.player.cycle.state);
        }}
      />

      <ResultModal result={result} onClaim={() => setClaimOpen(true)} onClose={() => setResult(null)} identity={identity} playerId={playerId} />
    </Row>
  );
}

function ResultModal({ result, onClaim, onClose, identity, playerId }: {
  result: SpinResult | null;
  onClaim: () => void;
  onClose: () => void;
  identity: 'GUEST' | 'REGISTERED';
  playerId?: string;
}) {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [declining, setDeclining] = useState(false);

  useEffect(() => {
    if (result && result.message && !result.reward && !/already have an active reward/i.test(result.message)) {
      message.info(result.message);
    }
  }, [result, message]);

  if (!result) return null;
  const win = !!result.reward;
  const waiting = !win && /already have an active reward/i.test(result.message);
  const overridden = win && /replaces your previous unclaimed reward/i.test(result.message);
  const swap = win && result.reward?.swapOffer === true;

  const decline = async () => {
    if (!result.reward?.claimToken || !playerId) return;
    setDeclining(true);
    try {
      await gql(declineSwapQ, { claimToken: result.reward.claimToken, playerId });
      message.success('Kept your current reward — spin again!');
      onClose();
    } catch (e: unknown) {
      message.error((e as Error).message);
    } finally {
      setDeclining(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 20,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(4,8,18,0.72)',
        backdropFilter: 'blur(6px)',
      }}
      onClick={onClose}
    >
      <div
        className="glass result-pop"
        style={{ width: 400, padding: 34, borderRadius: 20, textAlign: 'center' }}
        onClick={(e) => e.stopPropagation()}
      >
        {swap ? (
          <>
            <div style={{ fontSize: 72, lineHeight: 1, filter: 'drop-shadow(0 8px 30px rgba(245,166,35,.6))' }}>
              {prizeIcon(result.reward!.snapshot.type)}
            </div>
            <Typography.Title level={3} style={{ margin: '18px 0 4px' }}>
              <span className="gold-text">{result.prizeName}</span>
            </Typography.Title>
            <Typography.Text type="secondary">
              Different from your active reward! Keep this one — it <b>replaces</b> your current reward — or spin again and keep your current one.
            </Typography.Text>
            <div style={{ marginTop: 20, display: 'grid', gap: 10 }}>
              <Button type="primary" size="large" icon={<SwapOutlined />} onClick={onClaim}>
                Keep this — replaces current
              </Button>
              <Button size="large" icon={<ReloadOutlined />} loading={declining} onClick={decline}>
                Spin again — keep my current
              </Button>
            </div>
          </>
        ) : win ? (
          <>
            <div style={{ fontSize: 72, lineHeight: 1, filter: 'drop-shadow(0 8px 30px rgba(245,166,35,.6))' }}>
              {prizeIcon(result.reward!.snapshot.type)}
            </div>
            <Typography.Title level={3} style={{ margin: '18px 0 4px' }}>
              <span className="gold-text">{result.prizeName}</span>
            </Typography.Title>
            <Typography.Text type="secondary">
              {overridden
                ? 'This win replaces your previous unclaimed reward — latest one counts!'
                : identity === 'GUEST'
                  ? 'Take it with your phone + OTP, or play more — a new win replaces this one.'
                  : 'Claim it now — instantly, no OTP needed when signed in.'}
            </Typography.Text>
            <div style={{ marginTop: 20, display: 'grid', gap: 10 }}>
              <Button type="primary" size="large" icon={<GiftFilled />} onClick={onClaim}>
                Take it now
              </Button>
              <Button size="large" onClick={onClose}>
                {identity === 'GUEST' ? 'Play more — try your luck' : 'Later'}
              </Button>
            </div>
          </>
        ) : waiting ? (
          <>
            <Result
              status="info"
              icon={<span style={{ fontSize: 56 }}>⏳</span>}
              title="You already have a reward"
              subTitle={result.message}
            />
            <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
              <Button type="primary" size="large" icon={<GiftFilled />} onClick={() => navigate('/rewards')}>
                Manage my reward
              </Button>
              <Button size="large" onClick={onClose}>Keep it — spin again</Button>
            </div>
          </>
        ) : (
          <>
            <Result icon={<span style={{ fontSize: 64 }}>🍀</span>}
              title="So close!" subTitle={result.message || 'No prize this spin — try again!'} />
            <Button size="large" onClick={onClose}>OK</Button>
          </>
        )}
      </div>
    </div>
  );
}