import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { DatePicker, Button, Space, Tooltip, theme } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { rangePresets } from '../../utils/datePresets';

const { RangePicker } = DatePicker;

export const formatCurrency = (val: number, decimals = 2) => {
  const safe = Number.isFinite(val) ? val : 0;
  return `Rs. ${safe.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
};

export const formatCompactCurrency = (val: number) => {
  const safe = Number.isFinite(val) ? val : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rs. ${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}Rs. ${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 100_000) return `${sign}Rs. ${(abs / 1_000).toFixed(1)}k`;
  return `${sign}Rs. ${abs.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
};

export const formatAxisValue = (value: number) => {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(0)}k`;
  return `${safe}`;
};

export const formatPercent = (val: number, decimals = 1) => {
  const safe = Number.isFinite(val) ? val : 0;
  return `${safe.toFixed(decimals)}%`;
};

export const useAnalyticsTheme = () => {
  const { token } = theme.useToken();
  const isDark = token.colorBgContainer.toLowerCase() !== '#ffffff';

  return {
    token,
    isDark,
    gridStroke: isDark ? '#303030' : '#f0f0f0',
    axisTick: isDark ? '#9ca3af' : '#6b7280',
    tooltipStyle: {
      borderRadius: 10,
      border: `1px solid ${token.colorBorderSecondary}`,
      backgroundColor: token.colorBgElevated,
      color: token.colorText,
      boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
    },
    cardStyle: {
      borderRadius: 14,
      border: `1px solid ${token.colorBorderSecondary}`,
      height: '100%',
    },
  };
};

interface AnalyticsDateBarProps {
  dateRange: [Dayjs, Dayjs];
  onDateRangeChange: (range: [Dayjs, Dayjs]) => void;
  onRefresh?: () => void;
  loading?: boolean;
  extra?: React.ReactNode;
}

export const AnalyticsDateBar: React.FC<AnalyticsDateBarProps> = ({
  dateRange,
  onDateRangeChange,
  onRefresh,
  loading,
  extra,
}) => {
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHeaderSlot(document.getElementById('page-header-extra'));
  }, []);

  const handleRangeChange = (dates: null | [Dayjs | null, Dayjs | null]) => {
    if (dates && dates[0] && dates[1]) {
      onDateRangeChange([dates[0], dates[1]]);
    }
  };

  const controls = (
    <Space size={8} wrap>
      {extra}
      <RangePicker
        value={dateRange}
        onChange={handleRangeChange}
        presets={rangePresets}
        format="DD MMM YYYY"
        allowClear={false}
        size="middle"
        style={{ borderRadius: 8, height: 36 }}
      />
      {onRefresh && (
        <Tooltip title="Refresh data">
          <Button
            icon={<ReloadOutlined spin={loading} />}
            onClick={onRefresh}
            style={{ borderRadius: 8, height: 36 }}
          />
        </Tooltip>
      )}
    </Space>
  );

  if (headerSlot) {
    return createPortal(controls, headerSlot);
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
      {controls}
    </div>
  );
};
