import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/product.dart';
import '../providers/cart_provider.dart';
import '../widgets/primary_button.dart';
import 'cart_screen.dart';

class ProductDetailsScreen extends StatefulWidget {
  final Product product;

  const ProductDetailsScreen({super.key, required this.product});

  @override
  State<ProductDetailsScreen> createState() => _ProductDetailsScreenState();
}

class _ProductDetailsScreenState extends State<ProductDetailsScreen> {
  int _quantity = 1;

  Future<void> _addToCart() async {
    final navigator = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final cart = context.read<CartProvider>();
    final ok = await cart.addProduct(
      productId: widget.product.productId,
      quantity: _quantity,
    );
    if (!mounted) return;

    if (ok) {
      messenger.hideCurrentSnackBar();
      messenger.showSnackBar(
        SnackBar(
          content: Text('Added $_quantity × ${widget.product.productName} to cart'),
          backgroundColor: const Color(0xFF16A34A),
          action: SnackBarAction(
            label: 'VIEW CART',
            textColor: Colors.white,
            onPressed: () {
              messenger.hideCurrentSnackBar();
              navigator.push(
                MaterialPageRoute(builder: (_) => const CartScreen()),
              );
            },
          ),
        ),
      );
      navigator.pop();
    } else {
      messenger.hideCurrentSnackBar();
      messenger.showSnackBar(
        SnackBar(
          content: Text(cart.error ?? 'Could not add item'),
          backgroundColor: Colors.redAccent,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.product;
    final cart = context.watch<CartProvider>();
    final inStock = p.stockQuantity > 0;

    return Scaffold(
      appBar: AppBar(title: const Text('Product Details')),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Chip(
                      label: Text(p.categoryName),
                      visualDensity: VisualDensity.compact,
                    ),
                    const SizedBox(height: 10),
                    Text(
                      p.productName,
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      p.description ?? 'Verified store item from database.',
                      style: const TextStyle(color: Color(0xFF64748B)),
                    ),
                    const SizedBox(height: 16),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '₹${p.price.toStringAsFixed(2)}',
                              style: TextStyle(
                                fontSize: 26,
                                fontWeight: FontWeight.w800,
                                color: Theme.of(context).colorScheme.primary,
                              ),
                            ),
                            Text(
                              'GST: ${p.gstPercent.toStringAsFixed(0)}%',
                              style: const TextStyle(color: Color(0xFF64748B)),
                            ),
                          ],
                        ),
                        Chip(
                          backgroundColor: inStock
                              ? const Color(0xFFDCFCE7)
                              : const Color(0xFFFEE2E2),
                          label: Text(
                            inStock ? '${p.stockQuantity} in stock' : 'Out of Stock',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              color: inStock
                                  ? const Color(0xFF16A34A)
                                  : const Color(0xFFDC2626),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const Divider(height: 28),
                    Text('SKU: ${p.sku}', style: const TextStyle(fontSize: 13)),
                    const SizedBox(height: 4),
                    Text('Barcode: ${p.barcode} (${p.barcodeType})',
                        style: const TextStyle(fontSize: 13)),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 20),
            if (inStock)
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  IconButton.filledTonal(
                    onPressed: _quantity > 1
                        ? () => setState(() => _quantity -= 1)
                        : null,
                    icon: const Icon(Icons.remove),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 24),
                    child: Text(
                      '$_quantity',
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  IconButton.filledTonal(
                    onPressed: _quantity < p.stockQuantity
                        ? () => setState(() => _quantity += 1)
                        : null,
                    icon: const Icon(Icons.add),
                  ),
                ],
              ),
            const Spacer(),
            PrimaryButton(
              label: inStock ? 'Add to Shopping Cart' : 'Unavailable',
              icon: Icons.add_shopping_cart,
              isLoading: cart.isLoading,
              onPressed: inStock ? _addToCart : null,
            ),
          ],
        ),
      ),
    );
  }
}
