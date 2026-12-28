// The switch between the game and the man behind it: his name and the other games. The same in every game
const GAME = 'Pipa', ICON = '<path d="M13.5 2L20 8.5L13 17L6.5 8.5ZM13.5 2L13 17M6.5 8.5H20M13 17C13 19.5 10.5 18 9.5 19.5S7 21.5 4.5 21"/>';
const MAN = '<path d="M12 2.2L11.2 2.3L10.4 2.7L10.1 3L9.9 3.3L9.7 4.1L9.6 5L9.8 5.8L10.2 6.5L10.8 7L11 7.3L11 7.8L10.7 7.9L9.5 8.1L8.7 8.5L8.4 8.8L8.2 9.1L8.1 9.5L8.1 10L8.5 14.5L8.7 14.8L15.3 14.8L15.5 14.5L15.9 10L15.9 9.5L15.8 9.1L15.6 8.8L15.3 8.5L14.9 8.3L14.1 8L13.3 7.9L13 7.8L13 7.3L13.2 7L13.8 6.5L14.2 5.8L14.3 5.4L14.4 4.5L14.2 3.7L13.9 3L13.6 2.7L12.8 2.3L12 2.2ZM8.1 9.8L7.5 10.9L7.1 12.1L6.9 13.7L6.9 15.2M15.9 9.8L16.5 10.9L16.9 12.1L17.1 13.7L17.1 15.2M10.2 14.8L10.2 21.5L10.1 21.6L8.6 21.6M13.8 14.8L13.8 21.5L13.9 21.6L15.4 21.6M10.2 21.6L9.9 21.6M13.8 21.6L14.1 21.6M12 5.9L12.5 5.8L12.9 5.5L12.5 5.8L12 5.9L11.5 5.8L11.1 5.5L11.5 5.8L12 5.9M10 3.5L10.4 2.7L10.8 2.3L11 2.2L11.6 2.1L12.1 2.3L12.9 2L13.2 2.1L13.4 2.2L13.6 2.4L13.9 3L14 3.5"/><path class="ey" d="M11.15 4.3v.01M12.85 4.3v.01"/>';
const PAD = '<path d="M7.5 7H16.5C20 7 21.5 11 21.8 15C22 18.3 18.8 18.8 17 16L16 14.5H8L7 16C5.2 18.8 2 18.3 2.2 15C2.5 11 4 7 7.5 7ZM8 9.3V12.3M6.5 10.8H9.5"/><path class="ey" d="M15 11.8v.01M17 9.8v.01"/>'; // the games after it
const GAMES = [
  ['Dublin', 'https://beforeidie.live/'],
  ['Lukeni', 'https://haphfles.github.io/voltadomundo/'],
  ['Trash', 'https://haphfles.github.io/trash/'],
  ['xxx', 'https://haphfles.github.io/xxx/'],
  ['Pipa', 'https://haphfles.github.io/Pipa/'],
];
const CSS = `#by{position:fixed;z-index:9;left:22px;bottom:18px;display:flex;align-items:center;gap:20px;font-size:15px;line-height:1;color:var(--ink,#fff)}
#by button{all:unset;position:relative;box-sizing:border-box;flex:none;display:flex;align-items:center;justify-content:space-between;width:80px;height:38px;padding:0 6px;border:1px solid;border-radius:19px;cursor:pointer;touch-action:manipulation}
#by button::before{content:'';position:absolute;left:3px;top:3px;width:36px;height:30px;border-radius:15px;background:currentColor;transition:transform .45s cubic-bezier(.5,0,.2,1)}
#by.on button::before{transform:translateX(36px)}
#by svg{position:relative;width:26px;height:26px;margin:0 2px;fill:none;stroke:currentColor;stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round;overflow:visible;transition:color .3s .1s}
#by .ey{stroke-width:1.9}
#by:not(.on) button svg:first-child,#by.on button svg:last-child{color:var(--inv,#13242a)}
#by div{display:flex;align-items:center;gap:20px;visibility:hidden;opacity:0;transform:translateX(-10px);transition:opacity .35s,transform .45s cubic-bezier(.2,.7,.2,1),visibility 0s .45s}
#by.on div{visibility:visible;opacity:1;transform:none;transition-delay:0s}
#by b{font-weight:600;white-space:nowrap}
#by div svg{flex:none;margin:0 -8px 0 0;padding-left:20px;border-left:1px solid;box-sizing:content-box}
#by a{color:inherit;text-decoration:none;padding:12px 0;opacity:.9}
#by a:hover{opacity:1;text-decoration:underline;text-underline-offset:4px}
#by :focus-visible{outline:2px solid;outline-offset:3px}
@media(max-width:760px){#by{left:14px;bottom:calc(10px + env(safe-area-inset-bottom))}#by div{position:absolute;left:4px;bottom:calc(100% + 12px);flex-direction:column;align-items:flex-start;gap:0;transform:translateY(8px)}#by b{padding-bottom:12px}#by div svg{margin:0 0 4px -2px;padding:0;border:0}}
@media(prefers-reduced-motion:reduce){#by *,#by button::before{transition:none!important}}`;
(() => {
  const by = document.createElement('nav'), css = document.createElement('style'), svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; css.textContent = CSS; by.id = 'by';
  by.innerHTML = `<button type="button" role="switch" aria-checked="false" aria-label="The man behind ${GAME}">${svg(ICON)}${svg(MAN)}</button><div id="others"><b>Rafa Ferla</b>${svg(PAD)}${GAMES.filter(g => g[0] !== GAME).map(g => `<a href="${g[1]}">${g[0]}</a>`).join('')}</div>`;
  const b = by.firstChild; b.onclick = () => { b.setAttribute('aria-checked', by.classList.toggle('on')); b.blur(); };
  for (const n of ['pointerdown', 'mousedown', 'touchstart']) by.addEventListener(n, e => e.stopPropagation(), { passive: true });
  document.head.append(css); document.body.append(by);
})();
