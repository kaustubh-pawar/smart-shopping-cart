import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/order.dart';
import '../providers/auth_provider.dart';
import '../services/order_service.dart';
import '../widgets/primary_button.dart';
import 'qr_code_screen.dart';

class DigitalBillScreen extends StatefulWidget {
  final OrderModel order;

  const DigitalBillScreen({super.key, required this.order});

  @override
  State<DigitalBillScreen> createState() => _DigitalBillScreenState();
}

class _DigitalBillScreenState extends State<DigitalBillScreen> {
  late OrderModel _order;
  bool _downloading = false;

  @override
  void initState() {
    super.initState();
    _order = widget.order;
    _refreshIfIncomplete();
  }

  Future<void> _refreshIfIncomplete() async {
    if (_order.items.isNotEmpty && _order.qrToken != null) return;
    try {
      final service = OrderService(context.read<AuthProvider>().apiClient);
      final fresh = await service.getOrderDetails(_order.orderId);
      if (mounted) {
        setState(() => _order = fresh);
      }
    } catch (_) {}
  }

  Future<void> _verifyPdfAvailable() async {
    setState(() => _downloading = true);
    try {
      final service = OrderService(context.read<AuthProvider>().apiClient);
      final bytes = await service.downloadInvoicePdf(_order.orderId);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'PDF invoice downloaded (${(bytes.length / 1024).toStringAsFixed(1)} KB)',
          ),
          backgroundColor: const Color(0xFF16A34A),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString()),
          backgroundColor: Colors.redAccent,
        ),
      );
    } finally {
      if (mounted) setState(() => _downloading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isPaid = _order.paymentStatus == 'PAID';

    return Scaffold(
      appBar: AppBar(title: const Text('Digital Invoice')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'SmartCart Superstore',
                        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                      ),
                      Chip(
                        backgroundColor: isPaid
                            ? const Color(0xFFDCFCE7)
                            : const Color(0xFFFEF3C7),
                        label: Text(
                          _order.paymentStatus,
                          style: TextStyle(
                            fontWeight: FontWeight.w700,
                            color: isPaid
                                ? const Color(0xFF16A34A)
                                : const Color(0xFFD97706),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text('Invoice: ${_order.invoiceNumber ?? 'Pending'}'),
                  Text('Order #: ${_order.orderNumber}'),
                  if (_order.gatewayPaymentId != null)
                    Text('Payment Ref: ${_order.gatewayPaymentId}'),
                  const Divider(height: 24),
                  ..._order.items.map(
                    (item) => Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              '${item.productName} × ${item.quantity}',
                              style: const TextStyle(fontWeight: FontWeight.w500),
                            ),
                          ),
                          Text('₹${item.lineTotal.toStringAsFixed(2)}'),
                        ],
                      ),
                    ),
                  ),
                  const Divider(height: 24),
                  _line('Subtotal', _order.subtotal),
                  const SizedBox(height: 4),
                  _line('Tax / GST', _order.taxAmount),
                  const SizedBox(height: 8),
                  _line('Grand Total', _order.grandTotal, bold: true),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          if (isPaid) ...[
            PrimaryButton(
              label: 'Show Exit QR Code',
              icon: Icons.qr_code_2,
              onPressed: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(builder: (_) => QrCodeScreen(order: _order)),
                );
              },
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: _downloading ? null : _verifyPdfAvailable,
              icon: const Icon(Icons.picture_as_pdf_outlined),
              label: Text(
                _downloading ? 'Fetching PDF...' : 'Fetch PDF Invoice',
              ),
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(48),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _line(String label, double val, {bool bold = false}) {
    final style = TextStyle(
      fontSize: bold ? 17 : 14,
      fontWeight: bold ? FontWeight.w800 : FontWeight.w500,
    );
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: style),
        Text('₹${val.toStringAsFixed(2)}', style: style),
      ],
    );
  }
}
