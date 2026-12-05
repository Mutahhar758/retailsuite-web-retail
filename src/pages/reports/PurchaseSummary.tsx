import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Card, Typography, Form, DatePicker, Button,
  Space, message, Spin, Empty, Tooltip, Segmented, Select
} from 'antd';
import {
  SearchOutlined, PrinterOutlined, DownloadOutlined,
  ExportOutlined, FileExcelOutlined, FileTextOutlined,
  MenuFoldOutlined, MenuUnfoldOutlined, ShoppingOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import {
  reportService,
  type PurchaseSummaryResponse
} from '../../services/reportService';
import { vendorService, type VendorResponse } from '../../services/vendorService';
import { rangePresets } from '../../utils/datePresets';

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

export const PurchaseSummary: React.FC = () => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState<PurchaseSummaryResponse | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [groupBy, setGroupBy] = useState<'day' | 'month'>('day');
  const [vendors, setVendors] = useState<VendorResponse[]>([]);
  const [searchParams] = useSearchParams();

  useEffect(() => {
    return () => {
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
      }
    };
  }, [pdfUrl]);

  useEffect(() => {
    vendorService.getVendors()
      .then((res) => setVendors(Array.isArray(res) ? res : []))
      .catch(() => setVendors([]));
  }, []);

  useEffect(() => {
    const fromDateParam = searchParams.get('fromDate');
    const toDateParam = searchParams.get('toDate');
    const groupByParam = searchParams.get('groupBy') === 'month' ? 'month' : 'day';

    const start = fromDateParam
      ? dayjs(fromDateParam)
      : (groupByParam === 'month' ? dayjs().startOf('year') : dayjs().startOf('month'));
    const today = toDateParam ? dayjs(toDateParam) : dayjs();

    setGroupBy(groupByParam);
    form.setFieldsValue({
      dateRange: [start, today],
      groupBy: groupByParam,
      vendorAccount: undefined
    });
    handleSearch({ dateRange: [start, today], groupBy: groupByParam });
  }, [form, searchParams]);

  const handleSearch = async (values: any) => {
    setLoading(true);
    try {
      const fromDate = values.dateRange[0].format('YYYY-MM-DD');
      const toDate = values.dateRange[1].format('YYYY-MM-DD');
      const selectedGroupBy: 'day' | 'month' = values.groupBy || groupBy || 'day';
      const vendorAccount = values.vendorAccount || undefined;

      const [pdfBlob, rawData] = await Promise.all([
        reportService.getPurchaseSummaryPdf({ fromDate, toDate, groupBy: selectedGroupBy, vendorAccount }),
        reportService.getPurchaseSummary({ fromDate, toDate, groupBy: selectedGroupBy, vendorAccount })
      ]);

      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
      }
      const newUrl = URL.createObjectURL(pdfBlob);
      setPdfUrl(newUrl);
      setReportData(rawData);

      message.success(`Purchase Summary (${selectedGroupBy === 'month' ? 'Month-wise' : 'Day-wise'}) generated`);
    } catch (error: any) {
      console.error('Failed to generate Purchase Summary report', error);
      message.error(error?.response?.data?.message || 'Failed to generate report');
    } finally {
      setLoading(false);
    }
  };

  const handleGroupByChange = (val: 'day' | 'month') => {
    setGroupBy(val);
    const currentValues = form.getFieldsValue();
    const nextRange = val === 'month'
      ? [dayjs().startOf('year'), dayjs()]
      : [dayjs().startOf('month'), dayjs()];
    const updatedValues = {
      ...currentValues,
      groupBy: val,
      dateRange: currentValues.dateRange || nextRange
    };
    form.setFieldsValue(updatedValues);
    handleSearch(updatedValues);
  };

  const getExportFileName = (extension: string) => {
    const values = form.getFieldsValue();
    const fromStr = values.dateRange ? values.dateRange[0].format('YYYYMMDD') : dayjs().format('YYYYMMDD');
    const toStr = values.dateRange ? values.dateRange[1].format('YYYYMMDD') : dayjs().format('YYYYMMDD');
    const tag = (values.groupBy || groupBy) === 'month' ? 'Monthly' : 'Daily';
    return `PurchaseSummary_${tag}_${fromStr}_${toStr}.${extension}`;
  };

  const handleDownloadPdf = () => {
    if (!pdfUrl) return;
    const a = document.createElement('a');
    a.href = pdfUrl;
    a.download = getExportFileName('pdf');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDirectPrint = () => {
    if (!pdfUrl) return;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = pdfUrl;
    document.body.appendChild(iframe);

    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch (e) {
          console.error('Direct print failed', e);
          window.open(pdfUrl, '_blank');
        } finally {
          setTimeout(() => {
            if (document.body.contains(iframe)) {
              document.body.removeChild(iframe);
            }
          }, 1000);
        }
      }, 200);
    };
  };

  const handleOpenInNewTab = () => {
    if (pdfUrl) {
      window.open(pdfUrl, '_blank');
    }
  };

  const handleExportCsv = () => {
    if (!reportData || !reportData.lines || reportData.lines.length === 0) {
      message.warning('No data available to export.');
      return;
    }

    const isMonth = reportData.groupBy === 'month';
    const headers = [
      '#',
      isMonth ? 'Month' : 'Date',
      'Bills',
      'Returns',
      'Net Qty',
      'Gross Purchases',
      'Discount',
      'Returns Amount',
      'Net Purchases',
      'Cash Paid',
      'Balance'
    ];

    const rows = reportData.lines.map((l, index) => [
      index + 1,
      `"${l.periodLabel}"`,
      l.invoiceCount,
      l.returnCount,
      l.netQty.toFixed(2),
      l.grossPurchases.toFixed(2),
      l.discount.toFixed(2),
      l.returnAmount.toFixed(2),
      l.netPurchases.toFixed(2),
      l.cashPaid.toFixed(2),
      l.creditBalance.toFixed(2)
    ]);

    rows.push([
      'TOTAL',
      `"${reportData.periodCount} ${isMonth ? 'Months' : 'Days'}"`,
      reportData.totalInvoices,
      reportData.totalReturnInvoices,
      reportData.netQty.toFixed(2),
      reportData.totalGrossPurchases.toFixed(2),
      reportData.totalDiscount.toFixed(2),
      reportData.totalReturnAmount.toFixed(2),
      reportData.totalNetPurchases.toFixed(2),
      reportData.totalCashPaid.toFixed(2),
      reportData.totalCreditBalance.toFixed(2)
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = getExportFileName('csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    message.success('Exported to CSV');
  };

  const handleExportExcel = () => {
    if (!reportData || !reportData.lines || reportData.lines.length === 0) {
      message.warning('No data available to export.');
      return;
    }

    const values = form.getFieldsValue();
    const periodStr = values.dateRange
      ? `${values.dateRange[0].format('DD-MMM-YYYY')} to ${values.dateRange[1].format('DD-MMM-YYYY')}`
      : dayjs().format('DD-MMM-YYYY');
    const isMonth = reportData.groupBy === 'month';

    let rowsHtml = '';
    reportData.lines.forEach((l, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f9fafb';
      rowsHtml += `
        <tr style="background-color: ${bg};">
          <td style="border: 1px solid #e5e7eb; padding: 6px; text-align: center;">${idx + 1}</td>
          <td style="border: 1px solid #e5e7eb; padding: 6px; font-weight: 500;">${l.periodLabel}</td>
          <td style="text-align: right; border: 1px solid #e5e7eb; padding: 6px;">${l.invoiceCount}</td>
          <td style="text-align: right; border: 1px solid #e5e7eb; padding: 6px;">${l.returnCount}</td>
          <td style="text-align: right; border: 1px solid #e5e7eb; padding: 6px;">${l.netQty.toFixed(2)}</td>
          <td style="text-align: right; border: 1px solid #e5e7eb; padding: 6px;">${l.grossPurchases.toFixed(2)}</td>
          <td style="text-align: right; border: 1px solid #e5e7eb; padding: 6px;">${l.discount.toFixed(2)}</td>
          <td style="text-align: right; border: 1px solid #e5e7eb; padding: 6px; color: #b91c1c;">${l.returnAmount.toFixed(2)}</td>
          <td style="text-align: right; border: 1px solid #e5e7eb; padding: 6px; font-weight: bold; color: #4338ca;">${l.netPurchases.toFixed(2)}</td>
          <td style="text-align: right; border: 1px solid #e5e7eb; padding: 6px;">${l.cashPaid.toFixed(2)}</td>
          <td style="text-align: right; border: 1px solid #e5e7eb; padding: 6px;">${l.creditBalance.toFixed(2)}</td>
        </tr>
      `;
    });

    const excelHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
          table { border-collapse: collapse; width: 100%; margin-bottom: 16px; }
          th { background-color: #1e293b; color: #ffffff; border: 1px solid #cbd5e1; padding: 8px; font-size: 11px; }
          td { font-size: 11px; color: #1e293b; }
          .header-title { font-size: 16px; font-weight: bold; color: #0f172a; margin-bottom: 4px; }
          .sub-title { font-size: 12px; color: #64748b; margin-bottom: 12px; }
          .total-row { background-color: #f1f5f9; font-weight: bold; }
          .total-row td { border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; padding: 8px; }
        </style>
      </head>
      <body>
        <div class="header-title">PURCHASE SUMMARY REPORT (${isMonth ? 'MONTH-WISE' : 'DAY-WISE'})</div>
        <div class="sub-title">Period: <b>${periodStr}</b> &nbsp;|&nbsp; Total Bills: <b>${reportData.totalInvoices}</b></div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>${isMonth ? 'Month' : 'Date'}</th>
              <th>Bills</th>
              <th>Returns</th>
              <th>Net Qty</th>
              <th>Gross Purchases</th>
              <th>Discount</th>
              <th>Returns Amt</th>
              <th>Net Purchases</th>
              <th>Cash Paid</th>
              <th>Balance</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr class="total-row">
              <td colspan="2" style="text-align: left; padding: 8px;">GRAND TOTALS</td>
              <td style="text-align: right; padding: 8px;">${reportData.totalInvoices}</td>
              <td style="text-align: right; padding: 8px;">${reportData.totalReturnInvoices}</td>
              <td style="text-align: right; padding: 8px;">${reportData.netQty.toFixed(2)}</td>
              <td style="text-align: right; padding: 8px;">${reportData.totalGrossPurchases.toFixed(2)}</td>
              <td style="text-align: right; padding: 8px;">${reportData.totalDiscount.toFixed(2)}</td>
              <td style="text-align: right; padding: 8px; color: #b91c1c;">${reportData.totalReturnAmount.toFixed(2)}</td>
              <td style="text-align: right; padding: 8px; color: #4338ca;">${reportData.totalNetPurchases.toFixed(2)}</td>
              <td style="text-align: right; padding: 8px;">${reportData.totalCashPaid.toFixed(2)}</td>
              <td style="text-align: right; padding: 8px;">${reportData.totalCreditBalance.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob([excelHtml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = getExportFileName('xls');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    message.success('Exported to Excel');
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', backgroundColor: '#f8fafc' }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 20px',
        background: '#ffffff',
        borderBottom: '1px solid #e5e7eb'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <ShoppingOutlined style={{ fontSize: 24, color: '#4f46e5' }} />
          <div>
            <Title level={4} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
              Purchase Summary
            </Title>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Day-wise and month-wise purchases, returns, discounts, and cash payments
            </Text>
          </div>
        </div>

        <Space wrap>
          <Segmented
            value={groupBy}
            onChange={(val) => handleGroupByChange(val as 'day' | 'month')}
            options={[
              { label: 'Day-wise', value: 'day' },
              { label: 'Month-wise', value: 'month' }
            ]}
          />

          <Tooltip title={isCollapsed ? 'Show Parameters' : 'Hide Parameters'}>
            <Button
              icon={isCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setIsCollapsed(!isCollapsed)}
            />
          </Tooltip>

          {pdfUrl && (
            <>
              <Tooltip title="Direct 1-click print">
                <Button icon={<PrinterOutlined />} onClick={handleDirectPrint}>
                  Print PDF
                </Button>
              </Tooltip>
              <Button type="primary" icon={<DownloadOutlined />} onClick={handleDownloadPdf}>
                Download PDF
              </Button>
              <Button icon={<FileExcelOutlined />} onClick={handleExportExcel} style={{ color: '#15803d' }}>
                Export Excel
              </Button>
              <Button icon={<FileTextOutlined />} onClick={handleExportCsv} style={{ color: '#0284c7' }}>
                Export CSV
              </Button>
              <Tooltip title="Open in New Tab">
                <Button icon={<ExportOutlined />} onClick={handleOpenInNewTab} />
              </Tooltip>
            </>
          )}
        </Space>
      </div>

      <div style={{
        display: 'flex',
        flexDirection: 'row',
        gap: '16px',
        height: 'calc(100vh - 180px)',
        width: '100%',
        padding: '14px 16px 0 16px',
        boxSizing: 'border-box',
        overflow: 'hidden'
      }}>
        {!isCollapsed && (
          <div style={{
            width: '320px',
            minWidth: '320px',
            maxWidth: '320px',
            height: '100%',
            overflowY: 'auto'
          }}>
            <Card
              title={<span style={{ fontSize: 13, fontWeight: 600 }}>Report Parameters</span>}
              size="small"
              className="shadow-sm"
              style={{ borderRadius: 8, height: '100%' }}
            >
              <Form
                form={form}
                layout="vertical"
                onFinish={handleSearch}
                initialValues={{
                  dateRange: [dayjs().startOf('month'), dayjs()],
                  groupBy: 'day'
                }}
              >
                <Form.Item
                  name="groupBy"
                  label={<span style={{ fontSize: 12, fontWeight: 500 }}>Grouping</span>}
                >
                  <Segmented
                    block
                    value={groupBy}
                    onChange={(val) => setGroupBy(val as 'day' | 'month')}
                    options={[
                      { label: 'Day-wise', value: 'day' },
                      { label: 'Month-wise', value: 'month' }
                    ]}
                  />
                </Form.Item>

                <Form.Item
                  name="dateRange"
                  label={<span style={{ fontSize: 12, fontWeight: 500 }}>Accounting Period</span>}
                  rules={[{ required: true, message: 'Please select period range' }]}
                >
                  <RangePicker
                    presets={rangePresets}
                    format="DD-MMM-YYYY"
                    style={{ width: '100%' }}
                  />
                </Form.Item>

                <Form.Item
                  name="vendorAccount"
                  label={<span style={{ fontSize: 12, fontWeight: 500 }}>Vendor (Optional)</span>}
                >
                  <Select
                    allowClear
                    showSearch
                    placeholder="All Vendors"
                    optionFilterProp="label"
                    options={vendors.map(v => ({
                      value: v.account,
                      label: `${v.title} (${v.account})`
                    }))}
                  />
                </Form.Item>

                <div style={{ marginTop: 24 }}>
                  <Button
                    type="primary"
                    htmlType="submit"
                    icon={<SearchOutlined />}
                    loading={loading}
                    block
                    style={{
                      backgroundColor: '#4f46e5',
                      borderColor: '#4f46e5',
                      height: 38,
                      fontWeight: 500
                    }}
                  >
                    Generate Report
                  </Button>
                </div>
              </Form>
            </Card>
          </div>
        )}

        <div style={{
          flex: 1,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0
        }}>
          <Card
            size="small"
            style={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: 8,
              boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.05)',
              overflow: 'hidden'
            }}
            styles={{
              body: {
                flex: 1,
                padding: 0,
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                backgroundColor: '#525659'
              }
            }}
          >
            {loading ? (
              <div style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#f8fafc'
              }}>
                <Spin size="large" />
                <Text style={{ marginTop: 16, color: '#64748b' }}>Generating Purchase Summary report...</Text>
              </div>
            ) : pdfUrl ? (
              <iframe
                src={pdfUrl}
                title="Purchase Summary Preview"
                width="100%"
                height="100%"
                style={{ border: 'none', display: 'block' }}
              />
            ) : (
              <div style={{
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#f8fafc'
              }}>
                <Empty
                  description={
                    <span style={{ color: '#64748b' }}>
                      Select period and click <b>Generate Report</b> to view document.
                    </span>
                  }
                />
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};

export default PurchaseSummary;
