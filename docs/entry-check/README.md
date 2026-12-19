# Web集客 入口チェック

> 2026-12-19追記：ひちゃんの指示で一時非公開。公開ビルドから除外し、案内リンクとサイトマップ掲載を取り下げ、APIのworkers.dev・プレビューURLを無効化。ソースとD1は保持。以下の公開・運用記録は非公開化前の履歴。
作成：2026-12-19。ひちゃんの「SNS・YouTube以外で、AIで作り切れる集客サービス」の依頼に対する実装。

公開先：https://kugainc.com/check/

## 目的と選んだ入口

既存サービスの中で、相談を受注につなげる入口として、うさみみWebデザイン、ネットでLINK、くうがのAI活用サポートを優先した。家族向けアプリとB2Bの見込み客は目的が違うため、同じ診断画面で全サービスを売り込まない。ダンス教室向けのガイドには全国ダンスマップとDance Countへの、用途に合うリンクを置いた。

小さな事業者が自分の公開サイトを無料で点検でき、根拠と改善の順番を持ち帰れる実用サービス。運営者が毎日SNSを更新する必要はない。検索・既存サイト・他サイトの埋め込みフォームから訪れ、無料点検で困りごとを整理し、必要なときだけ既存サービスの相談に進める。

これは獲得経路の実装であり、見込み客の発生や売上を検証した結果ではない。公開時点で検索順位、検索エンジンの登録、被リンク、外部サイトへの設置、問い合わせ獲得は未確認。自動営業、メール送信、広告購入、偽レビュー、AI記事の大量生成は行っていない。

## 完成した機能

- 公開HTTPSページ1つのURL点検。タイトル、説明文、h1、スマホ設定、問い合わせリンク、料金・地域の手がかり、画像alt、言語、OGP、canonical、noindex、JSON-LD、hreflangの14項目。
- 「確認できた／要確認」と根拠を表示。品質採点・順位予測ではない。料金・地域は語句の検出であり、適切さは人が確認する。
- 要確認項目のうち優先度の高い3件、手動で確認する項目、結果のコピー・テキスト保存・印刷からのPDF保存。
- 架空の教室の見本。実在の診断と明確に区別する。
- サイトがない人向けの5問の準備メモ。入力を定型文に整理し、ブラウザ内で完成する。生成AIによる自動作文とは表示しない。
- 希望に合わせてWeb制作・多言語案内・AI活用支援へ案内。既存の問い合わせフォームに、同じタブのsessionStorageからメモを引き継ぐ。30分経過したものは使わず、読み出し時に削除。自動送信しない。
- 他サイト向けiframe。URLはフラグメントでチェック画面へ渡し、訪問者が許可を確認して実行する。結果や対象URLを含まないツール紹介リンク。
- 教室、小さな事業、多言語サイトの実務ガイド3本。用途ごとのオリジナル内容。
- 会社トップ、AI活用ページ、JA/ENツール一覧からのリンク。サイトマップ・canonical・OGP・JSON-LD・llms.txt。

## システムとデータ

フロント：このリポジトリのcheck/。Cloudflare Pages kuga-corporate-site。GitHub mainが本番。tools/build-public.pyで既存の公開静的ファイルとcheck/だけをdist/へコピーする。APIソース、テスト、運用文書は公開成果物に含めない。

API：Cloudflare Worker kuga-entry-check-api。
https://kuga-entry-check-api.hitomiusausa.workers.dev

api/wrangler.jsoncを正本とし、APIは別途デプロイする。mainへのpushだけではAPIは更新されない。

データベース：D1 kuga-entry-check-metrics。保存するのはUTC日付、操作名、入口の区分、合計件数だけ。入力URL・取得HTML・診断結果・利用者ID・IPアドレスはアプリのDBに保存しない。Workers Observabilityは無効。会社サイトに既存のCloudflare Web Analyticsの自動挿入があるためCSPでそのスクリプトと通信を許可する。Cloudflareによる通常の通信・セキュリティ処理も別にあり得る。IPはCloudflareの回数制限で一時利用する。結果共有はコピーや保存ファイルを使い、サーバーに公開レポートを作らない。

URLの点検はHTTPSだけ、認証情報・IPリテラル・内部ホスト名・クエリ・フラグメント・非標準ポートを拒否。A/AAAAの解決結果をpublic unicastに限定し、転送ごとに再確認。外部ページには利用者のCookieや認証情報を転送しない。Cloudflareエッジのfetchを使用し、ローカルネットワークには配置しない。最大4回のページ取得、18秒、1.5MBの上限。1 IPあたり約5回/分、全体約60回/分・Cloudflare拠点ごとの近似制限。CORSは利用者認証ではなく、APIは公開エンドポイント。

生成AI APIを利用しないため、利用ごとのLLM費用はない。Cloudflare Workers/D1の既存契約・利用枠は使用する。新しい有料プランの申し込み、ドメイン購入、DNS・メール設定変更は行わない。枠を超えた費用の扱いはアカウントの契約による。

## 開発・更新

```
python3 tools/dev-server.py          # http://127.0.0.1:8791/check/
python3 tools/build-public.py        # dist/に公開ファイル97件
cd api
npm ci
npm test
npm run deploy                     # Workerのみ
sh metrics.sh                      # 直近30日、test以外
```

Pagesは build command = `python3 tools/build-public.py`, output = `dist`。本番にpushする前に差分を確認する。APIは先に動作確認し、フロントを公開する。

## 計測と評価

イベント：visit / audit_success / audit_error / plan_created / download / print / share / embed_copy / consult_click / contact_open / contact_success。source = tools, home, ai, guide, widget, share等。テストではsrc=testを使う。共有や保存はブラウザが操作を受け付けたイベントであり、共有先での閲覧やPDF保存の完了までは証明しない。

集計は操作回数で、人数ではない。公開APIへの機械的送信や自己利用も混ざり得る。contact_successはブラウザが既存Formspreeの成功応答を受けた件数であり、メール受信箱への到着や商談成立の証明ではない。実際の問い合わせ内容と照合する。

公開後の判断目安（運用上の仮説）：2〜4週間程度を一つの確認期間とし、検索からの表示・流入、点検完了、相談画面への遷移、実問い合わせを分けて見る。流入がなければ入口や検索の表示状況、点検で止まるならエラーと対象ページの適合、相談前で止まるなら結果の役立ち方と依頼内容の相性を確かめる。少数のイベントだけで成否を決めない。

## 確認と残る限界

APIテスト8件：公開URL、IP分類、内部DNS拒否、危険な転送拒否、転送と文字コード、レスポンス制限、実HTMLRewriterでの解析、API入力・回数制限。コメント中のHTMLやscript中の料金を検出しないことも確認。

ブラウザ：実APIの点検、14項目表示、コピー用メモ、ダウンロード、PDF生成、フォーム引き継ぎ、フォームのモック成功、準備メモ、HTMLエスケープを確認。公開前プレビューで320/393/768/1280pxを確認し、320pxで見つかった装飾の横はみ出しを修正。確認画像はローカルoutput/playwright/。

フォームの本物のメール送信と実機スマホでの確認は実施していない。点検は取得HTMLのみで、JavaScript実行後の内容、検索順位、サイト全体、robots.txt、PageSpeed、実フォームの送信可否、集客効果は測定しない。

## 参照した一次情報

- https://kugainc.com/ と最新GitHub main（会社の現行サービス）
- https://developers.google.com/search/docs/fundamentals/creating-helpful-content
- https://developers.google.com/search/docs/fundamentals/using-gen-ai-content
- https://developers.google.com/search/docs/specialty/international/localized-versions
- https://developers.cloudflare.com/workers/runtime-apis/html-rewriter/
- https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- https://github.com/whitequark/ipaddr.js （MIT）
- https://github.com/fb55/entities （BSD-2-Clause）

## 公開時の記録

初回実装：3dc911a。Worker version：5f214cf2-ec45-48b4-860b-d18320903738。Pagesの旧build_configはbuild-config-before.jsonに保存。2026-12-19、API認証の更新タイミングでビルド設定の保存より先にmainの初回公開が走ったため、CLIの現行認証を再取得し、公開物をdist/に限定する設定を保存した。後続のmain更新でビルド設定の適用、運用文書の404、公開用の97ファイルを確認した。初回のroot配信で参照された非秘密のAPIソースは一部CDNキャッシュに残り、クエリ付きの新規取得では404。限定URLのパージはOAuthの権限不足で実行できなかった。現行成果物には含まれず、APIソース自体は公開GitHubにも収録される内容である。

公開前の非testイベント：directのvisit=2、audit_success=1は開発中の自己確認。実際の新規利用・獲得の証拠として数えない。


## 本番での受け入れ確認（2026-12-19 18:41〜18:44 JST）

- 通常URL https://kugainc.com/check/ が200。canonicalとOGP、最新版CSP、サイトマップ4 URLを取得して確認。プレビュー用noindexは本番のメインページにはない。埋め込みフォームだけはnoindex。
- くうが・うさみみWebデザインの公開サイトを実APIで点検し、14項目が表示された。320/393/768/1280pxで結果画面の横はみ出しなし。
- テキストファイルを実際にダウンロード。PDFはA4・3ページを生成し、テキスト抽出で点検本文を確認。保存先はoutput/playwright/live-report*。
- 外国語案内の希望からnetdelinkを選んだ相談フォームに、結果と用件が引き継がれた。準備メモからはwebの用件を選択して引き継がれた。
- 埋め込みコードをクリップボードへコピーできた。実際のウィジェットの送信から別タブが開き、対象URLの入力値とsrc=widgetが引き継がれること、許可チェックと点検は自動実行されないことを確認。
- ガイド3本を通常URL・320pxで確認。点検、準備メモ、相談引き継ぎ、ウィジェットの本番フローでJavaScriptのページエラーなし。既存Cloudflare計測のCSP違反は許可ドメイン追加後に解消を確認。
- 内部IP URLは本番APIでも400。APIテスト8件は全件成功。
- 本物の問い合わせメール送信、受信箱への到着、物理端末での操作、検索への登録・流入・問い合わせ獲得は未確認。運営者への連絡を勝手に増やさないため、送信の成功表示はローカルでFormspreeをモックして確認した。
- consult_clickは相談フォームと関連サービスへのリンクのクリック合計。contact_open/successと分けて読む。初期のwidget・directの操作も自己確認があるため、公開直後の数字は実利用として扱わない。
