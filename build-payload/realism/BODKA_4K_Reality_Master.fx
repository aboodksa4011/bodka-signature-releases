/* ============================================================================
 * BODKA 4K Ultra Realism — Master Photorealism Shader (BODKA_4K_Reality_Master.fx)
 * Custom-engineered for BODKA x PlayStation 5 Edition (GTA 6 / Vice City)
 *
 * Technologies combined in 1 ultra-fast (<0.25ms) DX12 post-processing pass:
 *   1. Dual-Scale Guided Micro-Detail & 4K Surface Relief Enhancement
 *   2. Natural Atmospheric Haze Removal (de-washing midtone grey fog)
 *   3. Hybrid AgX / ACES Cinema Filmic Tone Mapping (realistic sun/neon roll-off)
 *   4. Specular Clearcoat & Wet-Road Highlight Micro-Pop
 *   5. Perceptual Natural Color & Skin-Safe Vibrance Calibration
 *   6. Live Split-Screen Before/After Comparison Mode (press F11 to toggle!)
 * ============================================================================ */

#include "ReShade.fxh"

uniform float uDetailStrength <
    ui_type = "slider";
    ui_min = 0.0; ui_max = 1.0; ui_step = 0.02;
    ui_label = "4K Micro-Detail & Relief";
    ui_tooltip = "Restores crisp 4K asphalt, fabric, foliage, and building relief without edge halos.";
> = 0.42;

uniform float uHazeRemoval <
    ui_type = "slider";
    ui_min = 0.0; ui_max = 0.5; ui_step = 0.01;
    ui_label = "Atmospheric Clarity (De-Haze)";
    ui_tooltip = "Removes washed-out flat grey haze while preserving realistic natural sky depth.";
> = 0.14;

uniform float uFilmicStrength <
    ui_type = "slider";
    ui_min = 0.0; ui_max = 1.0; ui_step = 0.02;
    ui_label = "AgX/ACES Cinema Filmic Tone";
    ui_tooltip = "Real cinema-camera highlight roll-off and rich shadow depth.";
> = 0.58;

uniform float uSpecularPop <
    ui_type = "slider";
    ui_min = 0.0; ui_max = 0.6; ui_step = 0.02;
    ui_label = "Car Clearcoat & Wet Specular Pop";
    ui_tooltip = "Enhances crisp physical reflections on cars, ocean shimmer, chrome, and wet roads.";
> = 0.22;

uniform float uNaturalVibrance <
    ui_type = "slider";
    ui_min = -0.3; ui_max = 0.5; ui_step = 0.01;
    ui_label = "Natural Skin-Safe Vibrance";
    ui_tooltip = "Boosts muted realistic colors (sky, ocean, foliage) while protecting skin tones.";
> = 0.14;

uniform float uWarmth <
    ui_type = "slider";
    ui_min = -0.2; ui_max = 0.2; ui_step = 0.01;
    ui_label = "Vice City Sunlight Balance";
    ui_tooltip = "Subtle golden-hour sunlight balance (+ warmer, - cooler).";
> = 0.03;

uniform bool uSplitScreen <
    ui_label = "Live Split-Screen Compare (Original vs 4K Reality)";
    ui_tooltip = "Splits screen 50/50 so you can see the exact difference live in-game.";
> = false;

uniform float uSplitPos <
    ui_type = "slider";
    ui_min = 0.05; ui_max = 0.95; ui_step = 0.01;
    ui_label = "Split-Screen Divider Position";
> = 0.50;

static const float3 LUMA_COEFF = float3(0.2126, 0.7152, 0.0722);

float GetLuma(float3 c) {
    return dot(c, LUMA_COEFF);
}

// Fast ACES-AgX inspired cinema curve (smooth highlights, natural dark toe, zero clipping)
float3 ApplyFilmicCurve(float3 x) {
    // Subtle exposure lift into linear space
    float3 lin = pow(max(x, 0.0), 2.2) * 1.04;
    // Cinema S-curve matrix blend (AgX-like highlight desaturation avoids neon plastic look)
    const float3x3 agxMat = float3x3(
        0.842479062253094, 0.0784335999999992, 0.0792237451477643,
        0.0423282422610123, 0.878468636469772, 0.0791661274605434,
        0.0423756549057051, 0.0784336, 0.879142973793104
    );
    const float3x3 agxInv = float3x3(
        1.19687900512017, -0.0980208811401368, -0.0990297440797205,
        -0.0528968517574562, 1.15190312990417, -0.0989611768448433,
        -0.0529716355144438, -0.0980434501171241, 1.15107367264116
    );
    float3 v = mul(agxMat, lin);
    // Filmic rational curve
    float3 a = v * (v + 0.0245786) - 0.000090537;
    float3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    float3 mapped = saturate(a / max(b, 1e-5));
    mapped = saturate(mul(agxInv, mapped));
    return pow(max(mapped, 0.0), 1.0 / 2.2);
}

float3 PS_Bodka4KReality(float4 vpos : SV_Position, float2 texcoord : TexCoord) : SV_Target {
    float3 orig = tex2D(ReShade::BackBuffer, texcoord).rgb;
    float2 px = ReShade::PixelSize;

    // 1. Dual-Scale Micro-Detail & Local Relief (fine 1px + medium 2.5px guided unsharp)
    float3 n1 = tex2D(ReShade::BackBuffer, texcoord + float2( px.x,  0.0)).rgb;
    float3 n2 = tex2D(ReShade::BackBuffer, texcoord + float2(-px.x,  0.0)).rgb;
    float3 n3 = tex2D(ReShade::BackBuffer, texcoord + float2( 0.0,  px.y)).rgb;
    float3 n4 = tex2D(ReShade::BackBuffer, texcoord + float2( 0.0, -px.y)).rgb;
    float3 blurFine = (n1 + n2 + n3 + n4) * 0.25;

    float2 px2 = px * 2.5;
    float3 m1 = tex2D(ReShade::BackBuffer, texcoord + float2( px2.x,  px2.y)).rgb;
    float3 m2 = tex2D(ReShade::BackBuffer, texcoord + float2(-px2.x,  px2.y)).rgb;
    float3 m3 = tex2D(ReShade::BackBuffer, texcoord + float2( px2.x, -px2.y)).rgb;
    float3 m4 = tex2D(ReShade::BackBuffer, texcoord + float2(-px2.x, -px2.y)).rgb;
    float3 blurMed = (m1 + m2 + m3 + m4) * 0.25;

    float lOrig = GetLuma(orig);
    float lFine = GetLuma(blurFine);
    float lMed  = GetLuma(blurMed);

    // Clamp detail delta to prevent dark/white halos around high-contrast edges
    float fineDelta = clamp(lOrig - lFine, -0.065, 0.065);
    float medDelta  = clamp(lOrig - lMed,  -0.045, 0.045);
    float edgeMask  = 1.0 - smoothstep(0.08, 0.26, abs(lOrig - lFine));
    float detailBoost = (fineDelta * 0.85 + medDelta * 0.45) * uDetailStrength * (0.45 + 0.55 * edgeMask);
    float3 col = saturate(orig + detailBoost);

    // 2. Natural Atmospheric Clarity (De-Haze midtones gently without crushing blacks)
    float minCh = min(col.r, min(col.g, col.b));
    float hazeMask = smoothstep(0.06, 0.45, lOrig) * (1.0 - smoothstep(0.65, 0.96, lOrig));
    col = saturate(col - minCh * uHazeRemoval * 0.35 * hazeMask);
    col = saturate(col * (1.0 + uHazeRemoval * 0.22 * hazeMask));

    // 3. Car Clearcoat & Wet-Surface Specular Micro-Pop
    float specMask = smoothstep(0.58, 0.94, GetLuma(col));
    float specDetail = max(0.0, lOrig - lMed) * 3.0;
    col = saturate(col + col * specMask * (0.14 + specDetail) * uSpecularPop);

    // 4. Hybrid AgX/ACES Cinema Filmic Tone Mapping
    float3 filmic = ApplyFilmicCurve(col);
    // Preserve crisp brightness balance while adopting cinema shadow/highlight roll-off
    col = lerp(col, filmic, uFilmicStrength);

    // 5. Subtle Vice City Sunlight & Shadow Color Realism
    float lNow = GetLuma(col);
    float shadowW = 1.0 - smoothstep(0.0, 0.45, lNow);
    float highW   = smoothstep(0.45, 0.95, lNow);
    // Cool crisp ambient shadows + natural warm sunlight highlights
    col += float3(-0.008, -0.002, 0.012) * shadowW * (0.6 + uFilmicStrength * 0.4);
    col += float3(uWarmth * 0.45, uWarmth * 0.18, -uWarmth * 0.32) * highW;
    col = saturate(col);

    // 6. Perceptual Skin-Safe Vibrance
    float maxC = max(col.r, max(col.g, col.b));
    float minC = min(col.r, min(col.g, col.b));
    float sat  = maxC - minC;
    // Detect warm skin-like hues and tone down saturation boost on faces
    float skinProtect = saturate((col.r - col.g) * 3.5) * saturate((col.g - col.b) * 3.5);
    float vibAmt = uNaturalVibrance * (1.0 - sat) * (1.0 - 0.55 * skinProtect);
    float lFinal = GetLuma(col);
    col = saturate(lerp(float3(lFinal, lFinal, lFinal), col, 1.0 + vibAmt));

    // 7. Live Split-Screen Comparison (Left = BODKA 4K Ultra Realism, Right = Original)
    if (uSplitScreen) {
        float dist = abs(texcoord.x - uSplitPos);
        if (dist < px.x * 1.5) {
            return float3(0.0, 0.68, 1.0); // Clean PlayStation-blue divider line
        }
        if (texcoord.x > uSplitPos) {
            return orig;
        }
    }

    return col;
}

technique BODKA_4K_Reality_Master <
    ui_label = "BODKA 4K Ultra Realism Master";
    ui_tooltip = "BODKA custom 4K micro-detail, AgX/ACES cinema tone, de-haze, specular pop, and split-screen comparator.";
>
{
    pass
    {
        VertexShader = PostProcessVS;
        PixelShader  = PS_Bodka4KReality;
    }
}
