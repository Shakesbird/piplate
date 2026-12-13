// Only numeric coordinates and palette constants enter the SVG. Recipe text
// controls the composition locally and never becomes part of the markup.
export function recipeIllustration(title: string, ingredients: string[] = []) {
  const dish = title.toLowerCase();
  const food = [dish, ...ingredients].join(' ').toLowerCase();
  let seed = 17;
  for (const char of food) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const background = ['#d3dfd1', '#f2d3bb', '#ded8e5', '#c4dcde', '#f1dfae'][seed % 5];
  const sweet = !dish.includes('flammkuchen') && /kuchen|torte|cake|pancake|waff|dessert|müsli|porridge|joghurt|pudding|bircher|pfannkuchen|yogurt/.test(dish);
  const pizza = /pizza|flammkuchen/.test(dish);
  const soup = /suppe|soup|curry|eintopf|stew/.test(dish);
  const pasta = /pasta|nudel|spaghetti|linguine|ramen|noodle/.test(dish);
  const salad = /salat|salad/.test(dish);
  const sauce = /tomat|paprika|chili/.test(food) ? '#d85a36' : /spinat|brokkoli|erbs|pea|broccoli/.test(food) ? '#7ca35a' : '#efa541';
  const base = pizza ? '#ffdb83' : sweet ? '#fff1db' : soup ? sauce : salad ? '#61884c' : pasta ? '#d98233' : '#ecd4a0';
  const leaf = '<path d="M-19 0Q-5-26 20 0Q-5 24-19 0" fill="#498345"/><path d="M-17 0H13" stroke="#a4bd64" stroke-width="2"/>';
  const tomato = '<circle r="16" fill="#be3826"/><circle cy="-2" r="14" fill="#fa6340"/><path d="M-9-5Q-4-12 5-9" fill="none" stroke="#ffbe86" stroke-width="3"/>';
  const berry = '<circle r="12" fill="#403557"/><circle cx="-3" cy="-4" r="6" fill="#736a98"/><circle r="4" fill="#342e4d"/>';
  const topping = sweet ? [berry, berry, '<circle r="17" fill="#ffdb85"/><circle r="10" fill="#fff3bc"/>']
    : pizza ? [tomato, '<circle r="19" fill="#fff3cc"/>', leaf]
    : [leaf, /tomat|paprika|chili/.test(food) ? tomato : '<rect x="-12" y="-12" width="24" height="24" rx="6" fill="#de7732"/>',
      '<rect x="-10" y="-10" width="21" height="21" rx="5" fill="#fff1ce"/>'];
  const pieces: string[] = [];
  if (soup) pieces.push('<path d="M-105-24C-71-134 155-55 64 34S-80 14-22-10" fill="none" stroke="#ffe0a6" stroke-width="12" stroke-linecap="round"/>');
  if (pasta) {
    for (let i = 0; i < 20; i++) {
      pieces.push(`<ellipse rx="${75 + i * 5}" ry="${35 + i * 3}" transform="rotate(${i * 34})" fill="none" stroke="#ac5724" stroke-width="14"/>`);
      pieces.push(`<ellipse rx="${75 + i * 5}" ry="${35 + i * 3}" transform="rotate(${i * 34})" fill="none" stroke="#ffd574" stroke-width="10"/>`);
    }
  }
  if (salad || !(sweet || soup || pizza || pasta)) {
    for (let i = 0; i < 170; i++) {
      const radius = Math.round(Math.sqrt(random()) * 170);
      const shape = salad ? leaf : '<ellipse rx="11" ry="5" fill="#fff1cf"/>';
      pieces.push(`<g transform="rotate(${i * 137}) translate(${radius} 0) rotate(${Math.round(random() * 180)})">${shape}</g>`);
    }
  }
  const count = soup ? 10 : pizza ? 32 : 46;
  for (let i = 0; i < count; i++) {
    const radius = Math.round(160 * Math.sqrt((i + 0.3) / count));
    const shape = topping[Math.floor(random() * topping.length)];
    pieces.push(`<g transform="rotate(${i * 137}) translate(${radius} 0) rotate(${Math.round(random() * 180)})">${shape}</g>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-400 -300 800 600" width="800" height="600">
    <rect x="-400" y="-300" width="800" height="600" fill="${background}"/>
    <g transform="rotate(-23)" fill="#fff" opacity=".42"><rect x="-330" y="-500" width="156" height="1000"/><rect x="-163" y="-500" width="7" height="1000"/></g>
    <circle cx="8" cy="16" r="231" fill="#453625" opacity=".15"/>
    <circle r="230" fill="#fffaf0" stroke="#f3e8d5" stroke-width="6"/>
    <circle r="214" fill="none" stroke="#8da7a0" stroke-width="4"/>
    <circle r="183" fill="${base}" stroke="${pizza ? '#bf672c' : '#e1d3bd'}" stroke-width="${pizza ? 24 : 12}"/>
    ${pieces.join('')}
    <g transform="rotate(35) scale(1.45)">${leaf}</g><g transform="translate(36 -5) rotate(-35) scale(1.3)">${leaf}</g>
  </svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
