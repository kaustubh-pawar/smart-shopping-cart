import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:smart_shopping_cart/main.dart';
import 'package:smart_shopping_cart/models/cart.dart';
import 'package:smart_shopping_cart/models/product.dart';
import 'package:smart_shopping_cart/providers/cart_provider.dart';
import 'package:smart_shopping_cart/screens/product_details_screen.dart';
import 'package:smart_shopping_cart/services/api_client.dart';
import 'package:smart_shopping_cart/services/cart_service.dart';

class _FakeCartService extends CartService {
  _FakeCartService() : super(ApiClient());

  @override
  Future<Cart> addProduct({int? productId, String? barcode, int quantity = 1}) async {
    return Cart(
      cartId: 1,
      items: [
        CartItem(
          cartItemId: 10,
          productId: productId ?? 1,
          productName: 'Aloe Vera Moisturizing Soap 125g',
          sku: 'SSC-PRC-5002',
          barcode: 'SSC-PRC-5002',
          unitPrice: 75.0,
          gstPercent: 18.0,
          quantity: quantity,
          stockQuantity: 20,
          taxAmount: 13.5 * quantity,
          lineTotal: 88.5 * quantity,
        ),
      ],
      itemCount: quantity,
      subtotal: 75.0 * quantity,
      taxAmount: 13.5 * quantity,
      grandTotal: 88.5 * quantity,
    );
  }
}

void main() {
  testWidgets('SmartShoppingCartApp boots from splash to login screen',
      (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const SmartShoppingCartApp());
    expect(find.text('SmartCart'), findsOneWidget);

    await tester.pumpAndSettle();
    expect(find.text('Welcome to SmartCart'), findsOneWidget);
  });

  testWidgets('VIEW CART snackbar opens CartScreen after ProductDetailsScreen pops',
      (WidgetTester tester) async {
    const product = Product(
      productId: 5,
      productName: 'Aloe Vera Moisturizing Soap 125g',
      sku: 'SSC-PRC-5002',
      barcode: 'SSC-PRC-5002',
      barcodeType: 'CODE128',
      categoryId: 2,
      categoryName: 'Personal Care',
      price: 75.0,
      gstPercent: 18.0,
      stockQuantity: 20,
      status: 'active',
    );

    await tester.pumpWidget(
      ChangeNotifierProvider(
        create: (_) => CartProvider(cartService: _FakeCartService()),
        child: MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: Center(
                child: ElevatedButton(
                  onPressed: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => const ProductDetailsScreen(product: product),
                      ),
                    );
                  },
                  child: const Text('Open Product'),
                ),
              ),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Open Product'));
    await tester.pumpAndSettle();
    expect(find.text('Product Details'), findsOneWidget);

    await tester.tap(find.text('Add to Shopping Cart'));
    await tester.pumpAndSettle();

    expect(find.text('Open Product'), findsOneWidget);
    expect(find.text('VIEW CART'), findsOneWidget);

    await tester.tap(find.text('VIEW CART'));
    await tester.pumpAndSettle();

    expect(find.text('Shopping Cart'), findsOneWidget);
    expect(find.text('Aloe Vera Moisturizing Soap 125g'), findsOneWidget);
  });
}
