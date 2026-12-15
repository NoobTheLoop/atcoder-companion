#include <iostream>
#include <random>

// Every ninth seed tests the all-negative edge case.
int main() {
    unsigned seed;
    if (!(std::cin >> seed)) return 1;
    std::mt19937 rng(seed);
    int n = 1 + rng() % 12;
    std::cout << n << '\n';
    for (int i = 0; i < n; ++i) {
        int x = 1 + rng() % 20;
        if (seed % 9 == 0 || (i > 0 && rng() % 2)) x = -x;
        std::cout << x << (i + 1 == n ? '\n' : ' ');
    }
}
