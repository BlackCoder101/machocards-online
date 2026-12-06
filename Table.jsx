import { useEffect, useRef, useState } from 'react';
import Card from './Card.jsx';
import { SUITS } from './engine.js';

function useSize(ref) {
  const [size, setSize] = useState({ W: 900, H: 640 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const upd = () => setSize({ W: el.clientWidth, H: el.clientHeight });
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

// seat 0 (you) at the bottom; the next player is on your right, so play goes to the right
const ang = (i, n) => ((90 - (i * 360) / n) * Math.PI) / 180;

export default function Table({ st, mySeat, onPlay, banner }) {
  const ref = useRef(null);
  const { W, H } = useSize(ref);
  const mob = W < 640;
  const cx = W / 2;
  const cy = H / 2;
  const rx = Math.max(70, W / 2 - (mob ? 62 : 96));
  const ry = Math.max(100, H / 2 - (mob ? 84 : 98));
  const n = st.seats.length;
  const view = mySeat >= 0 ? mySeat : 0;
  const rel = (p) => (p - view + n) % n;
  const seatXY = (p) => {
    const th = ang(rel(p), n);
    return { x: cx + rx * Math.cos(th), y: cy + ry * Math.sin(th) };
  };

  const playing = st.phase === 'play';
  const myTurn = playing && st.turn === mySeat && mySeat >= 0 && !st.seats[mySeat]?.cpu;
  const curK = st.win !== null && st.win !== undefined ? st.wins.length - 1 : st.wins.length;
  const showDeck = st.deck?.length > 0 && st.phase !== 'shuffle' && st.phase !== 'collect' && st.phase !== 'waiting';
  const deckCenter = st.phase === 'deal' || st.phase === 'peek';

  return (
    <section className="arena" ref={ref}>
      <div className="felt">
        <div className="mark">♠♥♦♣</div>
      </div>

      {/* played cards stay lying on the table */}
      <div className={'trickLayer' + (st.phase === 'collect' ? ' collecting' : '')}>
        {st.pile.map((it, z) => {
          const th = ang(rel(it.p), n);
          const bx = cx + 0.46 * rx * Math.cos(th);
          const by = cy + 0.46 * ry * Math.sin(th);
          const tx = -Math.sin(th);
          const ty = Math.cos(th);
          const cur = it.k >= curK;
          const win = st.win === it.p && it.k === curK && st.win !== null;
          return (
            <div
              key={it.card.id + '-' + st.round}
              className={'tc' + (cur ? '' : ' old') + (win ? ' win' : '')}
              style={{ left: bx + tx * it.off + it.jx, top: by + ty * it.off + it.jy, zIndex: z + 1 }}
            >
              <div className="rot pop" style={{ transform: `rotate(${it.rot}deg)` }}>
                <Card card={it.card} />
              </div>
              {cur && <div className="who">{it.p === mySeat ? 'You' : st.seats[it.p]?.name}</div>}
            </div>
          );
        })}
        {st.req !== null && st.req !== undefined && (
          <div className="reqbadge">
            <div className={'sym ' + SUITS[st.req].c}>{SUITS[st.req].s}</div>
            <div className="lbl">REQUEST</div>
          </div>
        )}
      </div>

      {/* shuffle animation */}
      {st.phase === 'shuffle' && (
        <div className="shuffle" style={{ left: cx, top: cy }}>
          {Array.from({ length: 18 }, (_, k) => (
            <Card
              key={k}
              back
              className="sh"
              style={{ '--k': k, '--side': k % 2 ? 1 : -1, '--dx': (mob ? 46 : 70) + 'px', top: -k * 0.8 }}
            />
          ))}
        </div>
      )}

      {/* cards still in the deck / set aside */}
      {showDeck && (
        <div
          className="deckStack"
          style={
            deckCenter
              ? { left: cx, top: cy, '--sc': 1 }
              : { left: W - (mob ? 44 : 72), top: mob ? 36 : 50, '--sc': 0.72 }
          }
        >
          <Card back />
          <Card back />
          <Card back />
          <div className="dcount">
            {st.deck.length} {deckCenter ? 'cards' : 'aside'}
          </div>
        </div>
      )}

      {/* players */}
      <div className="seatLayer">
        {st.seats.map((s, p) => {
          const pos = seatXY(p);
          const mine = p === mySeat;
          const turn = playing && p === st.turn;
          const hand = st.hands?.[p] || [];
          const hasReq = st.req !== null && hand.some((c) => c.suit === st.req);
          const score = st.scores?.[p] ?? 0;
          return (
            <div
              key={s.id}
              className={'seat ' + (mine ? 'human' : 'other') + (turn ? ' turn' : '')}
              style={{ left: pos.x, top: pos.y }}
            >
              <div className="plabel">
                {st.round > 0 && p === st.dealer && (
                  <span className="dchip" title="Dealer">
                    D
                  </span>
                )}
                <span>
                  {mine ? 'You' : s.name}
                  {s.cpu ? ' 🤖' : ''}
                </span>
                <span className={'pts' + (score < 0 ? ' neg' : '')}>{score > 0 ? '+' + score : score}</span>
              </div>
              <div className="hand">
                {!hand.length && playing && <span className="none">no cards</span>}
                {hand.map((c) => {
                  const showFace = mine || c.peek;
                  const legal =
                    st.settings.level === 'easy' && (st.trick.length === 0 || !hasReq || c.suit === st.req);
                  const canClick = mine && myTurn;
                  return (
                    <span
                      key={c.id}
                      className="deal"
                      style={{ '--fx': cx - pos.x + 'px', '--fy': cy - pos.y + 'px' }}
                    >
                      <Card
                        card={c}
                        back={!showFace}
                        className={(canClick ? 'playable' : '') + (canClick && legal ? ' legal' : '') + (c.peek ? ' peek' : '')}
                        onClick={canClick ? () => onPlay(c.id) : undefined}
                      />
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {banner && (
        <div key={banner.id} className={'banner show ' + banner.kind}>
          {banner.text}
        </div>
      )}
    </section>
  );
}
