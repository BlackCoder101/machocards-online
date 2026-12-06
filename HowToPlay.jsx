export default function HowToPlay() {
  return (
    <section className="panel">
      <details>
        <summary>How to play</summary>
        <ul>
          <li>
            The dealer shuffles and deals 3 cards to each player, then 2 more, starting from the dealer's right. The rest
            are set aside.
          </li>
          <li>
            The player to the dealer's right leads. The suit of the card they play is the <b>request</b>, and play moves
            to the right.
          </li>
          <li>
            Everyone must play the requested suit if they have it. Having it but playing another kind is a <b>Gba</b>: −3
            points.
          </li>
          <li>The highest card of the requested suit wins the trick and leads next. Played cards stay on the table.</li>
          <li>
            After 5 tricks the <b>last winner</b> takes the reward: 1 point, but 3 if the winning card is a 6, or 2 if it
            is a 7.
          </li>
          <li>
            If the last two winning cards are 6s and/or 7s of different kinds, the last winner takes both rewards: 6+6 =
            6, 7+7 = 4, 6+7 = 5.
          </li>
          <li>The last winner then shuffles and deals the next round.</li>
          <li>
            Online: you have 40 seconds per move, then a safe card is played for you. If someone leaves, a computer takes
            their seat until they come back.
          </li>
        </ul>
      </details>
    </section>
  );
}
