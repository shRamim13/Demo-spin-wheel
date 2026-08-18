import { useCallback, useEffect, useState } from 'react';
import { App, Button, Card, Col, Result, Row, Segmented, Tag, Typography } from 'antd';
import { FireFilled, GiftFilled, LockFilled, CrownOutlined, UserOutlined, UserAddOutlined } from '@ant-design/icons';
import { activeCampaignQ, adminPrizesQ, gql, spinQ } from '../api/client';
import type { AuthResult, Campaign, Prize, SpinResult } from '../api/types';
import { useSession } from '../store/SessionContext';
import Wheel from '../components/Wheel';
import { useWheelSegments, prizeIcon } from '../components/wheel';
import ClaimModal from '../components/ClaimModal';
import LoginModal from '../components/LoginModal';

type Identity = 'GUEST' | 'REGISTERED';

export default function WheelPage() {
  const { deviceHash, fingerprint, playerId, setPlayer } = useSession();
  const { message } = App.useApp();
  const [identity, setIdentity] = useState<Identity>(playerId ? 'REGISTERED' : 'GUEST');
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<SpinResult | null>(null);
  const [claimOpen, setClaimOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [remaining, setRemaining] = useState(0);

  const segments = useWheelSegments(prizes, identity);

  const onLoggedIn = useCallback((auth: AuthResult) => {
    setPlayer(auth.player.id, auth.player.phone);
    setIdentity('REGISTERED');
  }, [setPlayer]);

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

  const spin = async () => {
    if (spinning) return;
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

  const resetClaim = useCallback(() => setClaimOpen(false), []);

  return (
    <Row gutter={[28, 28]} align="middle">
      <Col xs={24} lg={13} style={{ textAlign: 'center' }}>
        <Typography.Title className="app-title" level={1} style={{ color: '#fff', marginBottom: 6 }}>
          Spin it. <span className="gold-text">Win it.</span>
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ fontSize: 15, maxWidth: 460, margin: '0 auto 22px' }}>
          {identity === 'GUEST'
            ? 'Free spins as guest — win points instantly. Claim with your phone to unlock gifts, coupons & free delivery.'
            : `Welcome back! Better odds: ${prizes.filter((p) => p.odds.registered > 0).length} prize types in your pool.`}
        </Typography.Paragraph>

        <Segmented
          size="large"
          value={identity}
          onChange={(v) => setIdentity((v as Identity) || 'GUEST')}
          options={[
            {
              label: <span><UserOutlined /> Guest · {prizes.filter((p) => p.odds.guest > 0).length} prizes</span>,
              value: 'GUEST',
            },
            {
              label: <span><CrownOutlined /> Registered{playerId ? ' ✓' : ''}</span>,
              value: 'REGISTERED',
              disabled: !playerId,
            },
          ]}
          style={{ marginBottom: 28 }}
        />

        {identity === 'REGISTERED' && !playerId && (
          <Card className="glass" style={{ maxWidth: 460, margin: '0 auto 24px' }}>
            <Result
              status="info"
              title="Registered play"
              subTitle="Sign in with your phone + OTP to unlock your personal profile — better odds, fresher spin cycle."
              extra={
                <Button type="primary" icon={<UserAddOutlined />} onClick={() => setLoginOpen(true)}>
                  Sign in with phone
                </Button>
              }
            />
          </Card>
        )}

        {identity === 'GUEST' && (
          <div style={{ marginBottom: 22 }}>
            <Button ghost icon={<UserAddOutlined />} onClick={() => setLoginOpen(true)}>
              Sign in — better odds for registered users
            </Button>
          </div>
        )}

        <Wheel segments={segments} rotation={rotation} />

        <div style={{ marginTop: 34 }}>
          <Button
            size="large"
            type="primary"
            disabled={spinning || !campaign}
            onClick={spin}
            className="glow-btn spin-pulse"
            style={{ minWidth: 240, height: 54, fontSize: 17 }}
          >
            {spinning ? 'Spinning…' : <><FireFilled /> SPIN THE WHEEL</>}
          </Button>
          <div style={{ marginTop: 16, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <span className="quota-chip">🎡 {identity === 'GUEST' ? 'Guest' : 'Registered'}: {spinning ? '…' : remaining}/{limitFor ?? '?'} today</span>
            <span className="quota-chip">🖥️ Device: 40/day cap</span>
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
            <li>Win = <Tag color="orange">PROVISIONAL</Tag> — expires in {campaign?.provisionalTtlHours ?? 24}h if unclaimed.</li>
            <li>Claim with <b>phone + OTP</b> → instant registered account, 5 spins/day with <b>better odds</b>.</li>
            <li>One active reward: new wins go to <Tag color="purple">QUEUED</Tag> until your previous order is delivered.</li>
            <li>Points = ₩3/value, never drive your cart negative.</li>
          </ol>
        </Card>
      </Col>

      <ClaimModal
        open={claimOpen}
        claimToken={result?.reward?.claimToken ?? ''}
        prizeLabel={result?.prizeName ?? ''}
        onClose={resetClaim}
        onClaimed={(res) => {
          setPlayer(res.player.id, res.player.phone);
        }}
      />

      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} onLoggedIn={onLoggedIn} />

      <ResultModal
        result={result}
        onClaim={() => setClaimOpen(true)}
        onClose={() => setResult(null)}
        identity={identity}
      />
    </Row>
  );
}

function ResultModal({ result, onClaim, onClose, identity }: {
  result: SpinResult | null;
  onClaim: () => void;
  onClose: () => void;
  identity: Identity;
}) {
  const { message } = App.useApp();
  useEffect(() => {
    if (result && result.message && !result.reward) {
      message.info(result.message);
    }
  }, [result, message]);

  if (!result) return null;
  const win = !!result.reward;
  const queued = result.reward?.status === 'QUEUED';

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
        style={{ width: 380, padding: 34, borderRadius: 20, textAlign: 'center' }}
        onClick={(e) => e.stopPropagation()}
      >
        {win ? (
          <>
            <div style={{ fontSize: 72, lineHeight: 1, filter: 'drop-shadow(0 8px 30px rgba(245,166,35,.6))' }}>
              {prizeIcon(result.reward!.snapshot.type)}
            </div>
            <Typography.Title level={3} style={{ margin: '18px 0 4px' }}>
              <span className="gold-text">{result.prizeName}</span>
            </Typography.Title>
            <Typography.Text type="secondary">
              {queued
                ? 'Queued — claimable once your current order is delivered.'
                : identity === 'GUEST'
                  ? 'Claim with your phone + OTP within 24 hours.'
                  : 'Claim it now — it expires soon!'}
            </Typography.Text>
            <div style={{ marginTop: 20, display: 'grid', gap: 10 }}>
              {!queued && (
                <Button type="primary" size="large" icon={<GiftFilled />} onClick={onClaim}>
                  Claim with OTP
                </Button>
              )}
              <Button size="large" onClick={onClose}>{queued ? 'OK' : 'Later'}</Button>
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