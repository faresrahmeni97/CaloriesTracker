import 'package:flutter_test/flutter_test.dart';

import 'package:calories_tracker/core/util/dates.dart';
import 'package:calories_tracker/core/util/meal_parser.dart';

void main() {
  test('semaine : le lundi est le premier jour', () {
    expect(startOfWeek('2026-12-03'), '2026-11-30');
    expect(addDays('2026-12-31', 1), '2027-01-01');
    expect(addMonths('2026-01-31', 1), '2026-02-28');
  });

  test('analyse du tableau de repas', () {
    const text = '''
| Aliment | kcal | Prot | Gluc | Lip | Fibres |
|---|---|---|---|---|---|
| Oeufs | 150 | 12 | 1 | 10 | 0 |
| **Total journée** | 1 869 | 140,5 | 120 | 60 | 31 |

450 kcal brûlées, 12 345 pas
''';
    final t = extractTotals(text);
    expect(t.caloriesEaten, 1869);
    expect(t.proteinG, 140.5);
    expect(t.fiberG, 31);
    expect(t.caloriesBurned, 450);
    expect(t.steps, 12345);
  });
}
