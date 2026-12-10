import {AlertTriangle, CheckCircle2, Info, X} from 'lucide-react';
import {Badge, type BadgeProps} from '@/components/ui/badge';
import {Card, CardContent} from '@/components/ui/card';
import {IconButton} from '@/components/ui/icon-button';
import type {InsightSeverity, ProductivityInsight} from '@/features/productivity/types/analytics';

interface ProductivityInsightCardProps {
  insight: ProductivityInsight;
  onDismiss: (insight: ProductivityInsight) => void;
}

const SEVERITY_META: Record<
  InsightSeverity,
  {icon: typeof Info; iconTone: string; badgeVariant: BadgeProps['variant']}
> = {
  positive: {
    icon: CheckCircle2,
    iconTone: 'text-accent-secondary',
    badgeVariant: 'success',
  },
  warning: {
    icon: AlertTriangle,
    iconTone: 'text-status-warning',
    badgeVariant: 'warning',
  },
  info: {
    icon: Info,
    iconTone: 'text-accent-primary',
    badgeVariant: 'primary',
  },
};

export function ProductivityInsightCard({insight, onDismiss}: ProductivityInsightCardProps) {
  const meta = SEVERITY_META[insight.severity] ?? SEVERITY_META.info;
  const Icon = meta.icon;

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${meta.iconTone}`} />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-semibold text-content-main">{insight.title}</h4>
                <Badge variant={meta.badgeVariant}>{insight.category}</Badge>
              </div>
              <p className="text-xs leading-relaxed text-content-secondary">{insight.summary}</p>
              <p className="font-mono text-[11px] text-content-muted tabular-nums">
                {insight.supportingMetric}
              </p>
            </div>
          </div>

          <IconButton
            label={`Dismiss insight ${insight.title}`}
            size="sm"
            onClick={() => onDismiss(insight)}
            className="text-content-muted hover:text-content-main shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </CardContent>
    </Card>
  );
}
