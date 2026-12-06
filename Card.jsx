import { SUITS } from './engine.js';

export default function Card({ card, back, className = '', style, onClick, title }) {
  if (back || !card) {
    return <div className={'card back ' + className} style={style} onClick={onClick} />;
  }
  const face = card.r === 'J' || card.r === 'Q' || card.r === 'K';
  const corner = (
    <>
      <span>{card.r}</span>
      <span>{card.s}</span>
    </>
  );
  return (
    <div
      className={`card ${card.c} ${className}`}
      style={style}
      onClick={onClick}
      title={title || `${card.r} of ${SUITS[card.suit].n}`}
    >
      <div className="corner tl">{corner}</div>
      {face ? (
        <div className="pip face">
          <span className="big">{card.r}</span>
          <span className="su">{card.s}</span>
        </div>
      ) : (
        <div className="pip">{card.s}</div>
      )}
      <div className="corner br">{corner}</div>
    </div>
  );
}
