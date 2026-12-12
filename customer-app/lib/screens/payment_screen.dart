import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';
import '../models/order.dart';
import '../providers/auth_provider.dart';
import '../providers/cart_provider.dart';
import '../providers/order_provider.dart';
import '../services/payment_service.dart';
import '../widgets/primary_button.dart';
import 'digital_bill_screen.dart';

class PaymentScreen extends StatefulWidget {
  final OrderModel order;

  const PaymentScreen({super.key, required this.order});

  @override
  State<PaymentScreen> createState() => _PaymentScreenState();
}

class _PaymentScreenState extends State<PaymentScreen> {
  Razorpay? _razorpay;
  late final PaymentService _paymentService;

  PaymentOrderSession? _session;
  bool _isProcessing = false;
  String? _statusMessage;
  String? _errorMessage;

  bool get _supportsNativeRazorpay =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS);

  @override
  void initState() {
    super.initState();
    _paymentService = PaymentService(context.read<AuthProvider>().apiClient);
    if (_supportsNativeRazorpay) {
      _razorpay = Razorpay();
      _razorpay!.on(Razorpay.EVENT_PAYMENT_SUCCESS, _handlePaymentSuccess);
      _razorpay!.on(Razorpay.EVENT_PAYMENT_ERROR, _handlePaymentError);
      _razorpay!.on(Razorpay.EVENT_EXTERNAL_WALLET, _handleExternalWallet);
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) ScaffoldMessenger.of(context).hideCurrentSnackBar();
    });
  }

  @override
  void dispose() {
    _razorpay?.clear();
    super.dispose();
  }

  Future<void> _startRazorpayCheckout() async {
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    setState(() {
      _isProcessing = true;
      _errorMessage = null;
      _statusMessage = 'Creating payment session on server...';
    });

    try {
      final user = context.read<AuthProvider>().user;
      final session =
          await _paymentService.createPaymentOrder(widget.order.orderId);
      if (!mounted) return;
      _session = session;

      if (session.simulated) {
        setState(() {
          _isProcessing = false;
          _statusMessage = null;
        });
        await _openDevSimulationSheet(session);
        return;
      }

      if (!_supportsNativeRazorpay) {
        setState(() {
          _isProcessing = false;
          _statusMessage = null;
          _errorMessage =
              'Native Razorpay checkout runs on Android/iOS. For web/desktop testing without live keys, enable RAZORPAY_DEV_SIMULATION=true in backend/.env.';
        });
        return;
      }

      final options = {
        'key': session.razorpayKeyId,
        'amount': session.amountPaise,
        'name': 'SmartCart Superstore',
        'order_id': session.gatewayOrderId,
        'description': 'Order ${session.orderNumber}',
        'prefill': {
          'email': user?.email ?? '',
          'contact': user?.phone ?? '',
        },
        'theme': {'color': '#2563EB'},
      };

      setState(() => _statusMessage = 'Opening Razorpay checkout...');
      _razorpay?.open(options);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isProcessing = false;
        _statusMessage = null;
        _errorMessage = e.toString();
      });
    }
  }

  Future<void> _openDevSimulationSheet(PaymentOrderSession session) async {
    final approved = await showModalBottomSheet<bool>(
      context: context,
      isDismissible: false,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Razorpay Test Mode (Dev Simulator)',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            Text(
              'Order: ${session.orderNumber}\nGateway Order: ${session.gatewayOrderId}\nAmount: ₹${session.amountRupees.toStringAsFixed(2)}',
              style: const TextStyle(color: Color(0xFF475569)),
            ),
            const SizedBox(height: 18),
            FilledButton.icon(
              onPressed: () => Navigator.pop(ctx, true),
              icon: const Icon(Icons.check_circle_outline),
              label: const Text('Simulate Payment Success'),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: () => Navigator.pop(ctx, false),
              icon: const Icon(Icons.cancel_outlined, color: Colors.redAccent),
              label: const Text(
                'Simulate Payment Failure',
                style: TextStyle(color: Colors.redAccent),
              ),
            ),
          ],
        ),
      ),
    );

    if (!mounted) return;
    if (approved != true) {
      setState(() {
        _errorMessage = 'Payment cancelled or failed in test simulator.';
      });
      return;
    }

    setState(() {
      _isProcessing = true;
      _statusMessage = 'Verifying payment signature with server...';
      _errorMessage = null;
    });

    try {
      await _paymentService.devSimulatePayment(
        orderId: widget.order.orderId,
        razorpayOrderId: session.gatewayOrderId,
      );
      await _finalizeAndNavigate();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isProcessing = false;
        _statusMessage = null;
        _errorMessage = 'Server verification failed: $e';
      });
    }
  }

  Future<void> _finalizeAndNavigate() async {
    if (!mounted) return;
    context.read<CartProvider>().clearLocalCart();
    final updatedOrder = await context
        .read<OrderProvider>()
        .fetchOrderDetails(widget.order.orderId);

    if (!mounted) return;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(
        builder: (_) => DigitalBillScreen(
          order: updatedOrder ?? widget.order,
        ),
      ),
    );
  }

  Future<void> _handlePaymentSuccess(PaymentSuccessResponse response) async {
    if (!mounted) return;
    setState(() {
      _isProcessing = true;
      _statusMessage = 'Verifying payment signature with server...';
      _errorMessage = null;
    });

    try {
      final session = _session;
      await _paymentService.verifyPayment(
        orderId: widget.order.orderId,
        razorpayOrderId: response.orderId ?? session?.gatewayOrderId ?? '',
        razorpayPaymentId: response.paymentId ?? '',
        razorpaySignature: response.signature ?? '',
      );
      await _finalizeAndNavigate();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isProcessing = false;
        _statusMessage = null;
        _errorMessage = 'Server verification failed: $e';
      });
    }
  }

  void _handlePaymentError(PaymentFailureResponse response) {
    if (!mounted) return;
    setState(() {
      _isProcessing = false;
      _statusMessage = null;
      _errorMessage =
          'Payment cancelled or failed (${response.code}): ${response.message ?? 'Please retry.'}';
    });
  }

  void _handleExternalWallet(ExternalWalletResponse response) {
    if (!mounted) return;
    setState(() {
      _statusMessage = 'External wallet selected: ${response.walletName}';
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Razorpay Payment')),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Order ${widget.order.orderNumber}',
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text('Subtotal: ₹${widget.order.subtotal.toStringAsFixed(2)}'),
                    Text(
                        'Tax / GST: ₹${widget.order.taxAmount.toStringAsFixed(2)}'),
                    const Divider(height: 24),
                    Text(
                      'Payable Total: ₹${widget.order.grandTotal.toStringAsFixed(2)}',
                      style: TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                        color: Theme.of(context).colorScheme.primary,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
            if (_statusMessage != null)
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: const Color(0xFFE0F2FE),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  _statusMessage!,
                  style: const TextStyle(color: Color(0xFF0C4A6E)),
                ),
              ),
            if (_errorMessage != null)
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEE2E2),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(
                  _errorMessage!,
                  style: const TextStyle(color: Color(0xFF991B1B)),
                ),
              ),
            const Spacer(),
            const Text(
              'Your exit QR code and digital invoice are generated only after trusted server-side payment verification.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
            ),
            const SizedBox(height: 14),
            PrimaryButton(
              label: 'Pay with Razorpay (Test Mode)',
              icon: Icons.payment,
              isLoading: _isProcessing,
              onPressed: _startRazorpayCheckout,
            ),
          ],
        ),
      ),
    );
  }
}
