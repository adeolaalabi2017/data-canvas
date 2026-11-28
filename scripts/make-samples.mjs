// Writes the bundled sample files. Seeded, so every run produces the same bytes.
import { mkdirSync, writeFileSync } from 'node:fs';

let seed = 42;
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = (list) => list[Math.floor(random() * list.length)];
const pad = (n, width = 2) => String(n).padStart(width, '0');

const first = ['Amara', 'Bruno', 'Chen', 'Dalia', 'Emeka', 'Farah', 'Goran', 'Hana', 'Ivo', 'Jun', 'Kemi', 'Lars'];
const last = ['Okafor', 'Silva', 'Wei', 'Haddad', 'Novak', 'Iqbal', 'Petrov', 'Sato', 'Berg', 'Mensah'];
const cities = ['Lagos', 'Lisbon', 'Nairobi', 'Oslo', 'Osaka', 'Porto', 'Accra', 'Zagreb'];
const products = ['Solar panel', 'Inverter', 'Battery pack', 'Mounting kit', 'Smart meter', 'Cable set'];
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const customers = Array.from({ length: 200 }, (_, i) => {
  const name = `${pick(first)} ${pick(last)}`;
  return [`C${pad(i + 1, 4)}`, name, pick(cities), pick(['Home', 'Business', 'Public'])];
});

const orders = Array.from({ length: 1000 }, (_, i) => {
  const id = `O${pad(i + 1, 5)}`;
  const day = 1 + Math.floor(random() * 28);
  const month = 1 + Math.floor(random() * 12);
  let date = pick([
    `2025-${pad(month)}-${pad(day)}`,
    `${pad(day)}/${pad(month)}/2025`,
    `${day} ${months[month - 1]} 2025`,
    `${pad(day)}.${pad(month)}.25`,
  ]);
  // Fixed positions make the counts exact: 30 blank emails, 12 bad dates, 8 unknown customers.
  const email = i % 33 === 5 && i < 990 ? '' : `${id.toLowerCase()}@example.com`;
  if (i % 80 === 7 && i < 960) date = pick(['TBC', 'next week', '31/02/2025', '??']);
  const customer = i % 120 === 12 && i < 960 ? `C9${pad(i % 1000, 3)}` : pick(customers)[0];
  return [id, customer, email, date, pick(products), 1 + Math.floor(random() * 9), (20 + random() * 880).toFixed(2)];
});

// Exact copies of rows that have an email, scattered through the file.
const copies = orders.filter((row, i) => row[2] && i % 19 === 3).slice(0, 50);
const withCopies = [...orders];
copies.forEach((row, i) => withCopies.splice(40 + i * 20, 0, row));

const csv = (header, rows) => [header, ...rows].map((r) => r.join(',')).join('\n') + '\n';
mkdirSync('public/samples', { recursive: true });
writeFileSync('public/samples/customers.csv', csv(['customer_id', 'name', 'city', 'segment'], customers));
writeFileSync('public/samples/orders.csv', csv(['order_id', 'customer_id', 'email', 'order_date', 'product', 'quantity', 'amount'], withCopies));
