import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../models/order.dart';
import '../providers/auth_provider.dart';
import '../services/order_service.dart';

class QrCodeScreen extends StatefulWidget {
  final OrderModel order;

  const QrCodeScreen({super.key, required this.order});

  @override
  State<QrCodeScreen> createState() => _QrCodeScreenState();
}

class _QrCodeScreenState extends State<QrCodeScreen> {
  String? _qrToken;
  DateTime? _expiresAt;
  String _orderStatus = '';
  Timer? _timer;
  Timer? _pollTimer;
  Duration _remaining = Duration.zero;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _qrToken = widget.order.qrToken;
    _expiresAt = widget.order.qrExpiresAt;
    _orderStatus = widget.order.orderStatus;
    _loadQr();
    _pollTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (_orderStatus != 'EXIT_VERIFIED') {
        _loadQr(silent: true);
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pollTimer?.cancel();
    super.dispose();
  }

  Future<void> _loadQr({bool silent = false}) async {
    try {
      final service = OrderService(context.read<AuthProvider>().apiClient);
      final data = await service.getOrderQr(widget.order.orderId);
      if (!mounted) return;
      setState(() {
        _qrToken = data['qr_token'] as String?;
        _expiresAt = DateTime.tryParse('${data['qr_expires_at']}');
        _orderStatus = data['order_status'] as String? ?? _orderStatus;
        _loading = false;
      });
      if (_orderStatus == 'EXIT_VERIFIED') {
        _pollTimer?.cancel();
      }
      _startCountdown();
    } catch (_) {
      if (mounted && !silent) {
        setState(() => _loading = false);
        _startCountdown();
      }
    }
  }

  void _startCountdown() {
    _timer?.cancel();
    _updateRemaining();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) => _updateRemaining());
  }

  void _updateRemaining() {
    if (_expiresAt == null || !mounted) return;
    final diff = _expiresAt!.difference(DateTime.now());
    setState(() {
      _remaining = diff.isNegative ? Duration.zero : diff;
    });
  }

  String _formatDuration(Duration d) {
    final mins = d.inMinutes.remainder(60).toString().padLeft(2, '0');
    final secs = d.inSeconds.remainder(60).toString().padLeft(2, '0');
    return '${d.inHours > 0 ? '${d.inHours}:' : ''}$mins:$secs';
  }

  @override
  Widget build(BuildContext context) {
    final isVerified = _orderStatus == 'EXIT_VERIFIED';

    return Scaffold(
      appBar: AppBar(
        title: const Text('Exit Verification QR'),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadQr,
            tooltip: 'Refresh status',
          ),
        ],
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            children: [
              Text(
                'Order ${widget.order.orderNumber}',
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 6),
              Text(
                isVerified
                    ? 'Exit verified by store staff!'
                    : 'Present this QR code to the salesperson at the store exit.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: isVerified
                      ? const Color(0xFF16A34A)
                      : const Color(0xFF64748B),
                  fontWeight: isVerified ? FontWeight.w700 : FontWeight.w400,
                ),
              ),
              const SizedBox(height: 24),
              if (_loading)
                const CircularProgressIndicator()
              else if (_qrToken == null)
                const Text('QR code unavailable. Ensure payment is verified.')
              else
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      children: [
                        QrImageView(
                          data: _qrToken!,
                          version: QrVersions.auto,
                          size: 240,
                          backgroundColor: Colors.white,
                        ),
                        const SizedBox(height: 16),
                        if (isVerified)
                          const Chip(
                            backgroundColor: Color(0xFFDCFCE7),
                            label: Text(
                              'EXIT VERIFIED',
                              style: TextStyle(
                                color: Color(0xFF16A34A),
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          )
                        else
                          Chip(
                            backgroundColor: _remaining == Duration.zero
                                ? const Color(0xFFFEE2E2)
                                : const Color(0xFFE0F2FE),
                            label: Text(
                              _remaining == Duration.zero
                                  ? 'QR EXPIRED'
                                  : 'Valid for ${_formatDuration(_remaining)}',
                              style: TextStyle(
                                fontWeight: FontWeight.w700,
                                color: _remaining == Duration.zero
                                    ? const Color(0xFFDC2626)
                                    : const Color(0xFF0284C7),
                              ),
                            ),
                          ),
                        const SizedBox(height: 12),
                        TextButton.icon(
                          onPressed: () async {
                            await Clipboard.setData(
                              ClipboardData(text: _qrToken!),
                            );
                            if (!context.mounted) return;
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text(
                                  'QR token copied (paste in Salesperson Exit Gate to test)',
                                ),
                              ),
                            );
                          },
                          icon: const Icon(Icons.copy, size: 16),
                          label: const Text('Copy QR Token'),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
