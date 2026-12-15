#include <algorithm>
#include <iostream>
#include <vector>

// Maximum sum of a non-empty contiguous subarray.
int main() {
    int n;
    if (!(std::cin >> n) || n < 1) return 1;
    std::vector<int> a(n);
    for (int& x : a) std::cin >> x;
    int best = a[0];
    for (int i = 0; i < n; ++i) {
        int sum = 0;
        for (int j = i; j < n; ++j) {
            sum += a[j];
            best = std::max(best, sum);
        }
    }
    std::cout << best << '\n';
}
