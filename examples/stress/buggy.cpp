#include <algorithm>
#include <climits>
#include <iostream>

// Deliberate bug for the demo. Change best to INT_MIN to fix it.
int main() {
    int n;
    if (!(std::cin >> n) || n < 1) return 1;
    int best = 0, sum = 0;
    while (n--) {
        int x;
        std::cin >> x;
        sum = std::max(x, sum + x);
        best = std::max(best, sum);
    }
    std::cout << best << '\n';
}
