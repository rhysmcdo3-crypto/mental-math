/* The 24 mental math shortcuts and techniques, each tagged with the problem types it helps. */
(function (root) {
  const TIPS = [
    // Finance shortcuts
    { id: 'r72', title: 'Rule of 72', how: 'Years to double ≈ 72 ÷ rate. Use 114 to triple.', ex: 'At 8%, money doubles in about 9 years', helps: ['cagr', 'comp', 'moicirr', 'irrmoic'] },
    { id: 'flip', title: 'Percent flip', how: 'x% of y equals y% of x.', ex: '8% of 25 = 25% of 8 = 2', helps: ['pctof'] },
    { id: 'build', title: 'Build the percent', how: 'Split an awkward percent into easy pieces.', ex: '35% of $23.4M = 3 × $2.34M + $1.17M = $8.19M', helps: ['pctof', 'gross'] },
    { id: 'bpsm', title: 'Basis points of a million', how: '1 bp of $1M is $100.', ex: '37 bps of $86.5M ≈ 37 × 86.5 × $100 ≈ $320K', helps: ['bps', 'intcost'] },
    { id: 'p2b', title: 'Percent to bps', how: 'Move the decimal two places.', ex: '0.35% = 35 bps; 4.15% to 4.62% = 47 bps', helps: ['bps', 'dur', 'intcost'] },
    { id: 'frac', title: 'Fractions as percents', how: 'Know 1/6 = 16.7%, 1/7 = 14.3%, 1/8 = 12.5%, 1/9 = 11.1%, 1/12 = 8.3%.', ex: '$3M of $24M = 1/8 = 12.5%', helps: ['margin', 'growth', 'pe', 'payback', 'dil', 'cy'] },
    { id: 'loss', title: 'Losses need bigger gains', how: 'A drop of L needs a gain of L ÷ (1 − L) to recover.', ex: 'Down 20% needs up 25%; down 50% needs up 100%', helps: ['growth'] },
    { id: 'stack', title: 'Stacked changes', how: 'Up a% then up b% ≈ a + b + (a × b).', ex: 'Up 10% then down 10% = −1%', helps: ['apply', 'comp', 'annual', 'real'] },
    { id: 'two', title: 'Two years of growth', how: '(1 + r)² = 1 + 2r + r².', ex: '10% for 2 years = 21%', helps: ['comp', 'annual', 'irrmoic', 'pv'] },
    { id: 'qcomp', title: 'Quick compounding', how: 'Over n years, growth ≈ n × r + (n × (n − 1) ÷ 2) × r². Runs slightly low over long periods.', ex: '6.5% for 8 years ≈ 52% + 12% = 64% (true: 65%)', helps: ['comp', 'irrmoic', 'annual', 'pv'] },
    { id: 'splitm', title: 'Split the multiple', how: 'Break a multiple into whole and fraction.', ex: '8.5 × $23.4M = $187.2M + $11.7M = $198.9M', helps: ['mult', 'lev', 'cover'] },
    { id: 'easym', title: 'Easy multipliers', how: '× 5 = × 10 ÷ 2; × 25 = × 100 ÷ 4; × 12.5 = × 100 ÷ 8.', ex: '25 × $4.8M = $480M ÷ 4 = $120M', helps: ['mult', 'pe'] },
    { id: 'markup', title: 'Margin vs markup', how: 'Margin m equals markup m ÷ (1 − m).', ex: '20% margin = 25% markup', helps: ['margin', 'gross'] },
    { id: 'middle', title: 'Around a middle number', how: '(a + b)(a − b) = a² − b².', ex: '47 × 53 = 2,500 − 9 = 2,491', helps: ['warm'] },
    // General calculation techniques
    { id: 'l2r', title: 'Left to right', how: 'Add or multiply the biggest parts first, then the smaller ones.', ex: '$47.35M + $8.65M: 47 + 8 = 55, then 0.35 + 0.65 = 1, so $56M', helps: ['addsub', 'ev', 'blend'] },
    { id: 'round', title: 'Round and adjust', how: 'Use a round number, then correct for the difference.', ex: '$23.4M − $8.65M = 23.4 − 9 + 0.35 = $14.75M', helps: ['addsub', 'ev'] },
    { id: 'comp', title: 'Complements', how: 'Subtract from 1,000 by taking each digit from 9 and the last from 10.', ex: '1,000 − 386 = 614', helps: ['addsub'] },
    { id: 'splitx', title: 'Split and multiply', how: 'Break one number into parts and multiply each.', ex: '34 × 6 = 30 × 6 + 4 × 6 = 180 + 24 = 204', helps: ['mult', 'warm', 'intcost'] },
    { id: 'factor', title: 'Factor first', how: 'Break a multiplier into factors and do them one at a time.', ex: '$23.4M × 12 = 23.4 × 3 × 4 = 70.2 × 4 = $280.8M', helps: ['mult', 'warm'] },
    { id: 'close', title: 'Close together', how: 'Numbers near a round base z: (z + a)(z + b) = z(z + a + b) + ab.', ex: '106 × 108 = 100 × 114 + 48 = 11,448', helps: ['warm', 'comp'] },
    { id: 'square', title: 'Squaring', how: 'n² = (n + d)(n − d) + d², picking d to make a round number.', ex: '47² = 50 × 44 + 9 = 2,209', helps: ['warm'] },
    { id: 'smalld', title: 'Small denominators', how: 'Dividing by (1 − x) is about multiplying by (1 + x) when x is small.', ex: '$10M ÷ 0.98 ≈ $10.2M', helps: ['pv', 'gross', 'cy', 'real'] },
    { id: 'est', title: 'Estimate first', how: 'Round to 1 or 2 digits for a ballpark before working it exactly, and note which way you rounded.', ex: '7.35% of $48.2M ≈ 7% of 50 = 3.5, true answer a bit higher', helps: ['*'] },
    { id: 'digit', title: 'Digit-sum check', how: 'A product\'s digit sum (reduced to one digit) matches the product of the inputs\' digit sums.', ex: '34 × 6 = 204: 7 × 6 = 42 → 6, and 2 + 0 + 4 = 6', helps: ['warm'] },
  ];
  root.TIPS = TIPS;
})(typeof self !== 'undefined' ? self : this);
