#include <thread_pool.h>
thread_pool& GetKiCadThreadPool() { static thread_pool pool(2); return pool; }
void InvalidateKiCadThreadPool() {}
