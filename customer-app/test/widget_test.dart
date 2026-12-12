import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:smart_shopping_cart/main.dart';

void main() {
  testWidgets('SmartShoppingCartApp boots from splash to login screen',
      (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const SmartShoppingCartApp());
    expect(find.text('SmartCart'), findsOneWidget);

    await tester.pumpAndSettle();
    expect(find.text('Welcome to SmartCart'), findsOneWidget);
  });
}
