// Fixed English CTC network. Each request gets fresh, zero-filled WebAssembly memory.
#include "weights.h"

enum { features = 39, channels = 256, scores = 40 };
typedef float Vec __attribute__((vector_size(16)));
typedef struct {
    const unsigned char *packed;
    const float *scale, *bias;
} Layer;

#define LAYER(i) {packed##i, (const float *)scale##i, (const float *)bias##i}
static const Layer layers[] = {
    LAYER(0), LAYER(1), LAYER(2), LAYER(3), LAYER(4),
    LAYER(5), LAYER(6), LAYER(7), LAYER(8), LAYER(9)
};

// The first projection reads five overlapping frames. The eight middle projections
// add their rectified outputs to the residual. The final projection emits raw scores.
static void project(int layer, int frames, int inputs, int outputs, const float *src, float *dst) {
    const Layer *w = &layers[layer];
    int stride = layer == 0 ? features : inputs;
    for (int j = 0; j < outputs; j += 8) {
        _Alignas(16) float weights[channels * 8];
        for (int k = 0; k < inputs * 8; k++) {
            int byte = w->packed[(j * inputs + k) / 2];
            int code = (byte >> (4 * (k % 2))) & 15;
            weights[k] = ((code ^ 8) - 8) * w->scale[j + k % 8];
        }

        // Four frames share each pair of SIMD loads. Padded rows are discarded.
        const Vec *bias = (const Vec *)(w->bias + j);
        for (int t = 0; t < frames; t += 4) {
            Vec sums[4][2];
            for (int f = 0; f < 4; f++) {
                sums[f][0] = bias[0];
                sums[f][1] = bias[1];
            }
            for (int k = 0; k < inputs; k++) {
                const Vec *pair = (const Vec *)(weights + k * 8);
                for (int f = 0; f < 4; f++) {
                    float value = src[(t + f) * stride + k];
                    sums[f][0] += pair[0] * value;
                    sums[f][1] += pair[1] * value;
                }
            }
            for (int f = 0; f < 4; f++) {
                Vec *out = (Vec *)(dst + (t + f) * outputs + j);
                for (int i = 0; i < 2; i++) {
                    Vec v = sums[f][i];
                    if (layer < 9) v = __builtin_elementwise_max(v, (Vec){0});
                    if (layer > 0 && layer < 9) v += out[i];
                    out[i] = v;
                }
            }
        }
    }
}

// Reuse the input area for the temporal convolution and finally for the scores.
// The input starts two frames in to leave zero padding on both ends.
extern float __heap_base[];
static float *hidden;
float *input(unsigned frames) {
    unsigned long long padded = (frames + 3ULL) & ~3ULL;
    unsigned long long bytes = (unsigned)__heap_base + (2 * padded * channels + 4 * features) * sizeof(float);
    unsigned long long pages = (bytes + 65535) >> 16;
    unsigned have = __builtin_wasm_memory_size(0);
    if (pages > 65536 || (pages > have && __builtin_wasm_memory_grow(0, pages - have) == -1)) return 0;
    hidden = __heap_base + padded * channels + 4 * features;
    return __heap_base + 2 * features;
}

float *run(int frames) {
    float *work = __heap_base;
    project(0, frames, features * 5, channels, work, hidden);
    for (int i = 0; i < 8; i++) {
        int dilation = 1 << (i / 2);
        for (int t = 0; t < frames; t++) {
            float *row = work + t * channels;
            for (int j = 0; j < channels; j++)
                row[j] = ((const float *)offset)[i * channels + j];
            for (int k = 0; k < 5; k++) {
                int u = t + (k - 2) * dilation;
                if (u < 0 || u >= frames) continue;
                const float *filter = (const float *)depth + (i * 5 + k) * channels;
                for (int j = 0; j < channels; j++)
                    row[j] += hidden[u * channels + j] * filter[j];
            }
        }
        project(i + 1, frames, channels, channels, work, hidden);
    }
    project(9, frames, channels, scores, hidden, work);
    return work;
}
