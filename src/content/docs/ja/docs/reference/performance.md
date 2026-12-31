---
title: "パフォーマンス"
description: "Komapperによるデータベースアクセスを速くする方法"
---

## 概要 {#overview}

データベースアクセスが遅いときに確認する点を説明します。
コード例では[レシピ](/ja/docs/recipes/#overview)のエンティティクラスを使います。

## コネクションプールを使う {#connection-pool}

URLから`JdbcDatabase`を作った場合、Komapperはトランザクションごとに新しい接続を開きます。
トランザクションの外では、クエリごとに開きます。
試しに動かすには十分ですが、本番環境ではコネクションプールを使ってください。

JDBCでは、プールの`DataSource`を渡します。
次の例では[HikariCP](https://github.com/brettwooldridge/HikariCP)を使っています。

```kotlin
val dataSource = HikariDataSource(
    HikariConfig().apply {
        jdbcUrl = "jdbc:h2:mem:example;DB_CLOSE_DELAY=-1"
        maximumPoolSize = 10
    }
)
val db = JdbcDatabase(dataSource = dataSource, dialect = H2JdbcDialect())
```

R2DBCでは、依存関係に[r2dbc-pool](https://github.com/r2dbc/r2dbc-pool)を追加し、URLに`pool`を含めます。

```kotlin
val db = R2dbcDatabase("r2dbc:pool:h2:mem:///example?initialSize=2&maxSize=10")
```

Spring Bootのスターターでは、Spring Bootが設定した`DataSource`や`ConnectionFactory`が使われます。

## クエリの回数を減らす {#number-of-queries}

リストの要素ごとにクエリを実行すると、リストの長さに応じてクエリの回数が増えます(N+1問題)。
Komapperに遅延ロードはないため、この問題が起きるのは、ループの中でクエリを実行している箇所だけです。
関連するエンティティは[結合](/ja/docs/recipes/#relationships-join)か
[2回目のクエリ](/ja/docs/recipes/#relationships-second-query)で取得してください。

多くの行を同じように変更する場合は、エンティティを1件ずつ更新せず、
[1つのUPDATE文](/ja/docs/recipes/#transactions-bulk)を使ってください。

## 多くの行を追加する {#insert-many-rows}

エンティティのリストを追加する方法は2つあります。

```kotlin
// One statement: insert into department (name) values (?), (?)
db.runQuery {
    QueryDsl.insert(d).multiple(departments)
}

// One statement per entity, sent to the database 100 at a time
db.runQuery {
    QueryDsl.insert(d).batch(departments, batchSize = 100)
}
```

multiple
: すべての行を1つの文で送ります。
1つの文に含められるバインド変数の数はデータベースごとに上限があるため、大きなリストは`chunked`で分割してください。

batch
: ドライバのバッチ機能を使います。
バッチサイズのデフォルトは`10`と小さいため、大きなリストでは`batchSize`に大きな値を指定してください。
デフォルトは[executionOptions](/ja/docs/reference/database-config/#executionoptions)で変更できます。

データベースやドライバによっては、どちらかを使えません。

- H2、MariaDB、MySQL、PostgreSQLのR2DBCでは、`batch`を使えません
- Oracle DatabaseとSQL Serverでは、`@KomapperAutoIncrement`のあるエンティティに`batch`を使えません
- Oracle Databaseでは、`@KomapperAutoIncrement`のあるエンティティに`multiple`を使えません
- MariaDBとSQL Server、およびMySQLのR2DBCでは、`multiple`で生成されたキーを取得できません。
  `returnGeneratedKeys`オプションを`false`にすると使えます

これらの場合、Komapperは`UnsupportedOperationException`をスローします。

## 多くの行を読み取る {#read-many-rows}

`runQuery`は通常`List`を返すため、すべての行がメモリに載ります。
1行ずつ処理するには、`collect`を呼び出して`fetchSize`を指定します。

```kotlin
db.withTransaction {
    db.runQuery {
        QueryDsl.from(e)
            .options { it.copy(fetchSize = 100) }
            .collect { flow -> flow.collect { println(it.name) } }
    }
}
```

実際に行が少しずつ読み取られるかどうかは、ドライバによります。
たとえば、PostgreSQLのJDBCドライバでは、トランザクション内で`fetchSize`を指定した場合だけです。
MySQL Connector/Jでは、URLに`useCursorFetch=true`が必要です。

R2DBCでは、[flowQuery](/ja/docs/reference/database/#query-execution)関数で`Flow`を取得することもできます。

一部のカラムだけが必要なら、[select](/ja/docs/reference/query/querydsl/select/#select)で指定してください。
一部の行だけが必要なら、[ページング](/ja/docs/recipes/#pagination)を参照してください。

## 遅いクエリを探す {#find-slow-queries}

統計情報を有効にすると、SQLごとの実行回数と実行時間を確認できます。

```kotlin
val db = JdbcDatabase(dataSource = dataSource, dialect = H2JdbcDialect(), enableStatistics = true)
// Run queries, and then:
db.config.statisticManager.getStatistics()
    .sortedByDescending { it.execTotalTime }
    .forEach { println(it) }
```

統計情報は、`clear`を呼び出すまでメモリに保持されます。
詳細は[statisticManager](/ja/docs/reference/database-config/#statisticmanager)を参照してください。

データベースのツールで実行計画を調べるには、引数を含むSQLを
[`org.komapper.SqlWithArgs`のログ](/ja/docs/reference/logging/#orgkomappersqlwithargs)か
[dryRun](/ja/docs/reference/query/debugging/#dryrun)関数で取得してください。

JDBCでクエリの実行時間を制限するには、`queryTimeoutSeconds`オプションを指定します。
R2DBCでは、`queryTimeoutSeconds`と`maxRows`は適用されません。
R2DBCには最大行数の設定がないため、`limit`を使ってください。
タイムアウトはクエリごとではなく接続ごとに設定する仕様なので、ドライバやデータベースの設定を使ってください。
