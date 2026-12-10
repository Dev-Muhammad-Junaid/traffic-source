import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MetricStrip from '@/components/ui/MetricStrip';

const html = (metrics) => renderToStaticMarkup(createElement(MetricStrip, { metrics }));

describe('MetricStrip change colours', () => {
  it('marks a rise as good for ordinary metrics', () => {
    expect(html([{ label: 'Visitors', value: 10, change: 5 }])).toContain('metric-item-change up');
    expect(html([{ label: 'Visitors', value: 10, change: -5 }])).toContain('metric-item-change down');
  });

  it('marks a rise as bad when lower is better, keeping the arrow honest', () => {
    const up = html([{ label: 'Bounce rate', value: 60, change: 4, format: 'percent', lowerIsBetter: true }]);
    expect(up).toContain('metric-item-change down');
    expect(up).toContain('↑');
    const down = html([{ label: 'Bounce rate', value: 40, change: -4, format: 'percent', lowerIsBetter: true }]);
    expect(down).toContain('metric-item-change up');
    expect(down).toContain('↓');
  });
});
