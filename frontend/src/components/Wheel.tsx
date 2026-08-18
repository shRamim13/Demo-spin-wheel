import type { WheelSegment } from './wheel';

interface WheelProps {
  segments: WheelSegment[];
  rotation: number;
}

function describeArc(cx: number, cy: number, r: number, start: number, end: number): string {
  const startRad = ((start - 90) * Math.PI) / 180;
  const endRad = ((end - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  const large = end - start <= 180 ? 0 : 1;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
}

const SIZE = 420;
const CX = SIZE / 2;
const R = 195;

export default function Wheel({ segments, rotation }: WheelProps) {
  const step = 360 / segments.length;
  const mid = step / 2;
  const labelR = R - 38;

  return (
    <div className="wheel-wrap">
      <div className="wheel-glow" />
      <div className="wheel-ring" />
      <div
        className="wheel"
        style={{
          transform: `rotate(${rotation}deg)`,
          background:
            'radial-gradient(circle at 35% 30%, #18233f, #0e1730 70%), repeating-conic-gradient(#161f38 0deg 7.5deg, #101a30 7.5deg 15deg)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.6), inset 0 0 40px rgba(0,0,0,0.5)',
        }}
      >
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width="100%" height="100%">
          {segments.map((seg, i) => {
            const start = i * step;
            return (
              <path key={i} d={describeArc(CX, CX, R, start, start + step)} fill={seg.color} stroke="#0b1120" strokeWidth={2} />
            );
          })}
          {segments.map((seg, i) => {
            const start = i * step;
            const rad = ((start + mid - 90) * Math.PI) / 180;
            const x = CX + labelR * Math.cos(rad);
            const y = CX + labelR * Math.sin(rad);
            const dark = i % 2 === 1;
            return (
              <text
                key={`t${i}`}
                x={x}
                y={y}
                fill={dark ? '#241503' : '#fdf6e3'}
                fontSize={22}
                textAnchor="middle"
                dominantBaseline="central"
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {seg.short}
              </text>
            );
          })}
          {segments.map((seg, i) => {
            const start = i * step;
            const rad = ((start + mid - 90) * Math.PI) / 180;
            const x = CX + (labelR - 56) * Math.cos(rad);
            const y = CX + (labelR - 56) * Math.sin(rad);
            const dark = i % 2 === 1;
            return (
              <text
                key={`l${i}`}
                x={x}
                y={y}
                fill={dark ? '#241503' : '#fdf6e3'}
                fontSize={12.5}
                fontWeight={600}
                textAnchor="middle"
                dominantBaseline="central"
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {seg.label.length > 12 ? seg.label.slice(0, 11) + '…' : seg.label}
              </text>
            );
          })}
        </svg>
      </div>
      <div className="needle" />
      <div className="wheel-center">
        <span>
          WALTON
          <br />
          SPIN
        </span>
      </div>
    </div>
  );
}