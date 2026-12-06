# Python 匯出

把案例的 QUBO 匯出成可在本機 / Jupyter / Google Colab 執行的 Python。分兩層交付，
對應 Glover 等（2019）教學時的兩個抽象層級。

每支程式的開頭都寫明案例出自哪篇論文（案例的 `ref`，書目取自 `src/references.ts`）；QUBO 寫法照著或對照過另一篇論文時（`formulation`），也寫出那一篇。程式裡只有在只提到一篇論文時才會說「the paper」，所以不會指錯。Glover 等的 11 個算例，產出的程式與 v0.13.0 逐字相同。

## 1. 第一層「這一題」

`emitTier1()`。Q 以字面值寫進程式碼，直接建 BQM 並呼叫 sampler。

```python
N = 6
SENSE = "min"
OFFSET = 40  # additive constant dropped during the recast

Q = {
    (0, 0): -17, (0, 1): 20, (0, 2): 20, ...
}

qubo = Q if SENSE == "min" else {k: -v for k, v in Q.items()}
bqm = dimod.BinaryQuadraticModel.from_qubo(qubo)
```

三個容易寫錯的地方，都由產碼器處理掉：

- **上三角轉換**。`xᵀQx = Σ qᵢᵢxᵢ + Σ_{i<j} 2qᵢⱼxᵢxⱼ`，所以交給 `dimod` 的非對角
  係數是 `2qᵢⱼ`，不是 `qᵢⱼ`。
- **最大化的符號**。`dimod` 一律最小化，所以最大化問題送出前整份取負，回報時再翻回來。
- **加性常數**。QUBO 值與原始目標值差一個常數：`y_original = xᵀQx + OFFSET`。

這一層**沒有漂移風險**：數字來自頁面上顯示的同一份 `derive()` 結果。

## 2. 第二層「建模函式版」

`emitTier2()`。附上 `build_qubo()`，把原始約束模型當資料丟進去，在 Python 裡自己
推出 Q。這才是 Glover 等真正在教的東西：換一個模型，同一支函式照樣能用。

```python
MODEL = {
    "sense": "min",
    "num_vars": 6,
    "linear": [3, 2, 1, 1, 3, 2],
    "quadratic": [],
    "constraints": [
        {"coeffs": [1, 0, 1, 0, 0, 1], "rel": "=", "rhs": 1, "method": "transform1"},
        ...
    ],
}

Q_sym, OFFSET, N = build_qubo(MODEL, P=10)
Q = to_qubo_dict(Q_sym)
```

## ⚠️ 與 `derive.ts` 的同步約束（重要）

`src/python/module.ts` 的 `FUNCTION_MODULE` 是一段以 `String.raw` 內嵌的 Python，
它是下列 TypeScript 的**逐行移植**：

- `src/derive.ts` — `deriveModel` / `expandSlack`
- `src/reduce.ts` — `clausePolynomial` / `reduceHigherOrder`（連處理順序都要一致）
- `src/qubo.ts` — `QuboBuilder.addSquaredLinear` / `slackWeights` / `autoSlackBound`

**改動 TypeScript 端的推導時，必須同步更新這段 Python**，否則第二層會與 app 說不同的話。

這是全案唯一有同一個演算法存在兩份的地方，也因此是唯一會靜默漂移的地方。

### 驗證等價性

```bash
npm run verify:python
```

抽出真正的 `FUNCTION_MODULE`（不是複本），用系統 `python` 執行，餵進 app 所出貨的
同樣的模型集合，斷言三方一致：

```
Python build_qubo()  ==  TypeScript derive()  ==  案例自己的論文印出的 Q
```

模型的序列化走 `src/python/serialize.ts` 的 `toPythonModel()`，**與產碼器共用**，
所以驗證的是使用者實際複製到的那串 bytes，不是一份剛好目前一致的平行表示。

> `String.raw` 的坑：Python docstring 裡不要用反引號（markdown 習慣），會提前終止
> 模板字面值。

## 3. 產出的程式碼真的會跑嗎

```bash
npm run verify:emit
```

把產出的 Python **原封不動執行**，確認每個案例的兩層產碼都印出預期的答案。

不需要安裝任何套件：腳本注入純 stdlib 的樁模組，冒充 `dimod`、`dwave.samplers` 與
`dwave.system`，所以不會動到使用者的 Python 環境。

**每一個不需要 token 的 sampler 都會被實際執行**，而不是只跑 `ExactSolver`。理由是
它們各自產生**不同的程式**：不同的 import、不同的建構式，而 `mock` 那一支還是一個
包住另一個 sampler 的 composite。產碼器的錯誤正好會藏在這些差異裡。
三十五個案例（十一個 Glover 等的算例＋四個其他論文的算例＋二十個延伸案例）× 十二種 tier／sampler 組合，共 420 支程式。

富士通的兩個選項與 QUBO++ 的 ABS3 性質不同，驗證方式也不同：

- **`da`（DA 演算法的純 Python 版）不用樁，真的執行。**程式自帶 `digital_annealer()`
  （`src/python/digitalAnnealer.ts`，照 Aramon 2019 的 Algorithm 2，與 `samplers/digitalAnnealer.ts`
  同樣的預設溫度與偏移量），每個案例的兩層都必須由真正的退火達到參照答案。它是啟發式，種子固定所以結果穩定；
  改了排程或種子要重跑。
- **`amplify-da4`（透過 Fixstars Amplify 呼叫富士通第四代 DA）對樁執行。**沒有富士通 token 就無法真的跑。
  Amplify 的樁實作二元多項式、約束、模型與窮舉的 `solve()`，**把每條約束都當硬性條件**；
  `FujitsuDA4Client` 的樁只接受 Amplify 文件列出的屬性（`token`、`parameters.time_limit_sec`、
  `set_penalty_binary_polynomial`、`set_inequalities`、`set_one_way_one_hot_groups`、
  `set_two_way_one_hot_groups`），拼錯就失敗。它證明程式本身（約束轉換、符號、索引），
  **不**證明富士通的服務會回傳這個答案。第 2 層是「原生約束」寫法（來自 `hardware/daConstraints`），
  沒有單一 Q，所以檢查的是原始目標值與每條約束是否成立。
- **`abs3`（QUBO++ 的 ABS3，透過 `pyqbpp`）對樁執行。**`pyqbpp` 的原生函式庫只支援 Linux，所以 `verify:emit`
  用替身：二元變數、整數係數的運算式（浮點係數會丟 `TypeError`，與 pyqbpp 預設版本相同）、`simplify_as_binary`、
  窮舉的 `ABS3Solver.search()`。`search()` **只接受 pyqbpp 2026.11.20 的 `_ABS3_PARAMS` 裡的參數名**，拼錯就失敗
  （真的 pyqbpp 也是丟 `RuntimeError: unknown parameter`）。真的 ABS3 由下面的 `check:qbpp` 執行。

樁只能表達我們對 Amplify API 的理解，所以另有一道**選用**檢查補上這個缺口：

```bash
pip install amplify
npm run check:amplify      # 若 amplify 不在 PATH 上的 python，設 PYTHON=<直譯器路徑>
```

它用**真的 Amplify** 執行全部 70 支 `amplify-da4` 程式（35 案例 × 2 層）：變數、多項式、約束、模型、
`FujitsuDA4Client`（未知屬性會被拒絕）都是真的，也會跑 Amplify 自己的本機轉換 `to_unconstrained_poly()`。
只有 `solve()` 換成在真模型的變數上窮舉、以真約束的 `is_satisfied()` 篩選。所以它仍然**不**證明富士通的服務。
它需要安裝 Amplify，因此不在 `verify:all` 裡。

最近一次結果（2026-10-06）：**Amplify 1.7.3，62／62 通過**（當時 31 個案例；v0.15.0 新增的 4 個案例、8 支程式
還沒有在真的 Amplify 上跑過，`verify:emit` 的替身執行已通過）。附帶確認：`FujitsuDA4Client` 預設就開啟
`set_penalty_binary_polynomial` 與 `set_inequalities`；產出的程式仍明寫出來，讀者才看得到提交的是什麼。
算例比對的是案例自己的論文印出的答案。延伸案例沒有論文答案，比對的是 `solveConstrained()` 窮舉原始約束模型得到的最佳值，
產出的程式在預期答案的註解裡也是這樣標示來源。

### 真的 ABS3：`check:qbpp`

```powershell
# pyqbpp 只支援 Linux。Windows 從 PowerShell 經 WSL 執行（Git Bash 會改寫環境變數裡的 /root/... 路徑）：
$env:WSL_DISTRO = "<發行版名稱>"; $env:PYTHON = "<WSL 內裝了 pyqbpp 的 python>"
npm run check:qbpp            # 裝置自動偵測（有 GPU 就用 GPU）
npm run check:qbpp -- --cpu   # 把 ABS3Solver(f) 換成 ABS3Solver(f, 0)，強制只用 CPU
```

Linux 上直接 `PYTHON=<直譯器> npm run check:qbpp`。它把全部 70 支 `abs3` 程式（35 案例 × 2 層）寫進暫存目錄，
**每支各開一個行程、原封不動地執行**（就像讀者自己執行），用真的 pyqbpp 與真的 ABS3 求解，每支都必須印出參照答案。
ABS3 是啟發式，所以通過是「這些案例在產出的時間上限下」的實測，不是保證。它需要 Linux 上的 pyqbpp，因此不在 `verify:all` 裡。

最近一次結果（2026-12-06）：**pyqbpp 2026.11.20（Python 3.12.16，WSL2 Ubuntu 20.04），70／70 通過；強制 CPU 也是 70／70。**

| 項目 | 實測 |
|---|---|
| `qbpp-license` | `No license key.`，`Variable Limit: 100/100 (CPU/GPU)`（沒有設定任何金鑰） |
| `max_var_count()` | 100 |
| 裝置 | 自動偵測時 70 支全部 `GPU`（NVIDIA RTX 2080 Max-Q，compute capability 7.5）；`--cpu` 時 70 支全部 `CPU` |
| 耗時（每支，含 import 與裝置初始化；`time_limit=1.0`） | GPU：2.0–3.0 秒（中位數 2.6），共 178 秒；CPU：1.6–2.2 秒（中位數 1.8），共 129 秒 |
| 最大案例 | 16 個變數（`graph-isomorphism-c4`、`multiple-knapsack`、`clique-partitioning`） |

附帶確認：

- **不帶金鑰時不連網。**用 `strace -f -e trace=connect` 追蹤一次求解，只有本機的 `AF_UNIX` 連線，沒有任何網路連線；
  在沒有網路的 namespace（`unshare -n`）裡照樣求解、`max_var_count()` 一樣是 100。只有用 `qbpp-license` 啟用金鑰時才會連授權伺服器。
  這一版也**不會**自動啟用試用授權：試用版要先 `qbpp-license -s` 取得註冊碼，再到 QUBO++ 的入口網站註冊。
- pyqbpp 預設版本只收**整數係數**（`2.0 * x` 是 `TypeError`）。第 2 層的 `build_qubo()` 可能給出 `20.0` 這種浮點數，
  所以產出的程式先檢查每個係數都是整數，再轉成 `int`；不是整數就印出可讀的錯誤而不是默默截斷。
- 係數全為零的變數會從運算式消失，不在解裡（`sol(q[i])` 會丟例外），產出的程式以 `sol.has()` 判斷並讀成 0。
- `sol.info["mode"]` 會回報這次用的是 `GPU` 還是 `CPU`，產出的程式會印出來。

這一道檢查的是**只存在於產碼器裡**的邏輯：上三角轉換、最大化符號翻轉、加性常數還原、
變數索引對應。前兩道驗證都抓不到這些。

> **綠燈代表什麼、不代表什麼。**樁裡每一個 sampler 都是同一個窮舉求解器換個名字，
> 這是刻意的。它證明的是**程式**：import 解得開、建構式形狀正確、`sample()` 收得下
> 那些關鍵字、符號與常數與索引都對。它**不**證明模擬退火會找到參照答案：
> 那是關於 sampler 的宣稱，只有跑真的才算數。

## Sampler 目錄

`src/python/samplers.ts`。分兩區的理由是教學上的：

| Sampler | 套件 | 需要 token | 規模 |
|---|---|---|---|
| `dimod.ExactSolver` | `dimod` | ✗ | ≤ 約 20 變數，保證最佳 |
| `TabuSampler` | `dwave-samplers` | ✗ | 數千變數 |
| `SimulatedAnnealingSampler` | `dwave-samplers` | ✗ | 數千變數 |
| `MockDWaveSampler` + `EmbeddingComposite` | `dwave-system` | ✗ | 受 minor-embedding 限制 |
| `DWaveSampler` + `EmbeddingComposite` | `dwave-ocean-sdk` | ✓ | 受 minor-embedding 限制 |
| `LeapHybridSampler` | `dwave-ocean-sdk` | ✓ | 數萬變數 |
| `da`：Digital Annealer algorithm（純 Python） | 無 | ✗ | 啟發式，適合數十個變數；不是富士通硬體 |
| `amplify-da4`：`FujitsuDA4Client`（Fixstars Amplify） | `amplify` | ✓（富士通） | 第四代 DA，最多 10 萬變數 |
| `abs3`：QUBO++ `ABS3Solver`（`pyqbpp`，廣島大學中野研究室） | `pyqbpp` | ✗ | GPU＋CPU 啟發式；**只支援 Linux**（Windows 用 WSL2）；不帶金鑰可解 100 變數以內 |

參考案例集最大 16 變數，都在 `ExactSolver` 射程內，所以無需 token 的四個選項
產出的程式碼是**真的能跑並得到參照答案**（論文印的答案，或約束窮舉的最佳值）的，不是示意用的。

**`mock` 是其中最有意思的一個。**`MockDWaveSampler` 提供的是真實的求解器拓樸，
所以 `EmbeddingComposite` 會做**真正的 minor-embedding**，chains 是真的 chains，
被模擬的只有退火本身。它支持的宣稱是「embedding 這條路已完整實作並實際執行」，
而不是「在量子退火機上求解」。換成 `qpu` 那一列是換一組憑證，不是改程式。

## 安裝指令

`InstallBlock` 提供 pip / conda / uv 三選一。兩個刻意的決定：

- **不用 `[extras]` 方括號語法**。方括號在 zsh 與 PowerShell 是萬用字元，需要分 shell
  引號；明確列出套件名則 cmd / PowerShell / bash / zsh 通用。
- **conda 用 meta-package `dwave-ocean-sdk`**。conda-forge 上有它的正式 feedstock，
  而細分的 `dwave-samplers` 不保證有。pip / uv 則走最小集合。

Shell 的安裝指令與 Notebook 第一個 cell 的 `!pip install` **不共用字串**，前者是
shell，後者需要 `!` 前綴。

## Notebook / Colab

`buildNotebook()` 產生 cell 陣列，`buildIpynb()` 序列化成可上傳的 `.ipynb`。
第一個 cell 是安裝，需要 token 的 sampler 會多一個設定 `DWAVE_API_TOKEN` 的 cell。
`SamplerSpec.platform` 為 `'linux'` 的 sampler（目前只有 `abs3`），安裝 cell 前面會註明只能在 Linux 執行
（Colab 是 Linux；Windows 請在 WSL2 裡開 notebook），以及第一次 import 會下載約 560 MB 的原生函式庫。
Colab 上安裝 pyqbpp 尚未實測。

交付方式是**下載 `.ipynb` → Colab「檔案 → 上傳筆記本」**。零額外基礎建設、零漂移。

> 未來若要加「Open in Colab」徽章（`colab.research.google.com/github/...`），
> 建議在 build 階段用同一支 generator 把 notebook 產進 repo，維持同源，
> 而不是手動維護一份副本。
