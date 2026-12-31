---
title: "トラブルシューティング"
description: "よくあるエラーと対処方法"
---

## 概要 {#overview}

よくあるエラーや想定と違う結果について、原因と対処方法を説明します。

## ビルド時のエラー {#build}

### `Meta.employee`が`Unresolved reference`になる {#unresolved-metamodel}

メタモデルが生成されていません。次の点を確認してください。

- KSPプラグインが適用されていて、`komapper-processor`が`implementation`ではなく`ksp`で宣言されている
- クラスに`@KomapperEntity`が付いている、または定義クラスに`@KomapperEntityDef`が付いている
- クラスを追加した後に一度ビルドしている。`./gradlew build`を実行してください
- `org.komapper.core.dsl.Meta`と、生成された拡張プロパティをインポートしている。拡張プロパティは、エンティティクラスと同じパッケージにあります

```kotlin
plugins {
    kotlin("jvm") version "..."
    id("com.google.devtools.ksp") version "..."
}

dependencies {
    ksp("org.komapper:komapper-processor:$komapperVersion")
}
```

KSP自体がエラーを報告している場合は、先にそれを直してください。他のエラーは、その結果であることがよくあります。

### `first`、`count`、`desc`が`Unresolved reference`になる {#unresolved-function}

これらは拡張関数やトップレベル関数なので、インポートが必要です。
`first`、`single`、`map`のようにクエリの最後に呼び出す関数は`org.komapper.core.dsl.query`から、
`count`、`desc`、`+`のように式で使う関数は`org.komapper.core.dsl.operator`からインポートしてください。

## 接続時のエラー {#connection}

### `The dialect is not found` {#dialect-not-found}

使用するデータベースと、JDBCかR2DBCかに合ったDialectのモジュールを追加してください。
たとえば`komapper-dialect-postgresql-jdbc`です。モジュールの名前はメッセージに表示されます。
一覧は[Dialect](/ja/docs/reference/dialect/)を参照してください。

### H2のインメモリデータベースでテーブルが見つからない {#table-not-found}

H2は、最後の接続が閉じられるとインメモリデータベースを削除します。
コネクションプールを使わない場合、トランザクションやクエリが終わるたびに削除されます。
`jdbc:h2:mem:example;DB_CLOSE_DELAY=-1`のように、URLに`DB_CLOSE_DELAY=-1`を付けてください。

### その他のデータベースでテーブルやカラムが見つからない {#naming}

デフォルトでは、Komapperは名前を小文字のスネークケースに変換します。たとえば`departmentId`は`department_id`になります。
ログでSQLを確認してください。実際のテーブルと名前が違う場合は、`@KomapperTable`と`@KomapperColumn`で指定するか、
[komapper.namingStrategy](/ja/docs/reference/annotation-processing/#komappernamingstrategy)を変更してください。
データベースが大文字と小文字を区別する場合や、名前が予約語の場合は、
これらのアノテーションの`alwaysQuote`プロパティで名前を引用符で囲んでください。

## クエリ実行時のエラー {#runtime}

### `WHERE clause not found` {#where-not-found}

UPDATEまたはDELETEのクエリに検索条件がないため、他の行を守るためにKomapperが実行を止めました。
よくある原因は、比較演算子の引数が`null`であることです。その場合、条件は省かれます。
クエリを組み立てる前に値を確認してください。

すべての行を変更したい場合は、DELETEなら`all()`を呼び出すか、
[allowMissingWhereClause](/ja/docs/reference/query/querydsl/update/#options)オプションを`true`にしてください。

### `OptimisticLockException` {#optimistic-lock}

エンティティクラスに`@KomapperVersion`のプロパティがあり、IDとバージョンの両方に一致する行がありませんでした。
読み取った後に行が更新または削除されたか、古いエンティティがクエリに渡されています。
更新した後は、クエリが返すエンティティを使ってください。バージョンが1つ上がっています。
[同時更新に対処する](/ja/docs/recipes/#transactions-optimistic-lock)も参照してください。

### `EntityNotFoundException` {#entity-not-found}

`@KomapperVersion`のプロパティがないエンティティを更新または削除しようとしましたが、そのIDの行がありません。

### `UniqueConstraintException` {#unique-constraint}

同じキーの行がすでにあります。
既存の行をそのままにする、または更新するには、
[onDuplicateKeyIgnore](/ja/docs/reference/query/querydsl/insert/#onduplicatekeyignore)や
[onDuplicateKeyUpdate](/ja/docs/reference/query/querydsl/insert/#onduplicatekeyupdate)を使ってください。

### `NoSuchElementException`や`Flow has more than one element` {#no-element}

`first`と`single`には少なくとも1行が必要で、`single`は2行以上ある場合も失敗します。
行がない可能性があるなら、`firstOrNull`を使ってください。

### `UnsupportedOperationException` {#unsupported}

`returning`や`batch`などの機能を、データベースまたはドライバがサポートしていません。理由はメッセージに表示されます。
`batch`と`multiple`の制限は[多くの行を追加する](/ja/docs/reference/performance/#insert-many-rows)を参照してください。

メッセージがない場合は、引数なしの`count()`を`having`で使っていないか確認してください。
Komapper 8.0.1以前では使えないため、代わりに`count(e.id)`のようにカラムを渡してください。

## 想定と違う結果 {#results}

### SQLに条件が含まれない {#condition-ignored}

引数が`null`の比較演算子は省かれます。`null`の行を検索するには`isNull`を使ってください。
[演算子の選び方](/ja/docs/recipes/#search-operators)を参照してください。

### `notInList`の結果が0件になる {#empty-list}

リストが空の場合、SQLは`not in (null)`になり、どの行にも一致しません。リストが空なら条件を省いてください。

### SQLを確認する方法 {#see-sql}

`org.komapper.Sql`カテゴリのログレベルをDEBUGにしてください。
引数も確認するには、`org.komapper.SqlWithArgs`をTRACEにします。
詳細は[ロギング](/ja/docs/reference/logging/)を参照してください。

クエリを実行せずにSQLを確認するには、[dryRun](/ja/docs/reference/query/debugging/)を呼び出します。
