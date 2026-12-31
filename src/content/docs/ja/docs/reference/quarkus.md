---
title: "Quarkus"
---

## 概要 {#overview}

Komapperは[Quarkus](https://ja.quarkus.io/)のエクステンション`komapper-quarkus-jdbc`を提供します。
このエクステンションは、Quarkusのデータソースから`JdbcDatabase`のBeanを生成し、
KomapperをQuarkusが管理するトランザクションに参加させます。

利用するには、Quarkus 4とJRE 21以上が必要です。
対応しているのはJDBCのみです。R2DBC用のエクステンションはありません。

動作する完全なコードについては
[quarkus-jdbc](https://github.com/komapper/komapper-examples/tree/main/quarkus-jdbc) プロジェクトを参照ください。

## インストール {#installation}

KotlinとGradleを使うQuarkusのプロジェクトで、
エクステンション、Komapperの[ダイアレクト](/ja/docs/reference/dialect/)、QuarkusのJDBCドライバのエクステンション、
アノテーションプロセッサを依存関係に追加します。
次の例はPostgreSQLの場合です。

```kotlin
plugins {
    kotlin("jvm")
    kotlin("plugin.allopen")
    id("io.quarkus")
    id("com.google.devtools.ksp")
}

val quarkusVersion: String by project
val komapperVersion: String by project

dependencies {
    implementation(enforcedPlatform("io.quarkus:quarkus-bom:$quarkusVersion"))
    implementation("io.quarkus:quarkus-kotlin")
    implementation("io.quarkus:quarkus-jdbc-postgresql")
    implementation("org.komapper:komapper-quarkus-jdbc:$komapperVersion")
    implementation("org.komapper:komapper-dialect-postgresql-jdbc:$komapperVersion")
    ksp("org.komapper:komapper-processor:$komapperVersion")
}

allOpen {
    annotation("jakarta.ws.rs.Path")
    annotation("jakarta.enterprise.context.ApplicationScoped")
}
```

QuarkusがBeanのプロキシを生成できるように、`allOpen`ブロックでBeanのクラスをopenにします。

`komapper-slf4j`、`komapper-datetime-jdbc`、`komapper-template`の各モジュールはエクステンションに含まれるため、
宣言は不要です。

## データソース {#datasource}

Quarkusの仕様に従って、データソースをapplication.propertiesに設定します。
詳細は [Configure data sources in Quarkus](https://quarkus.io/guides/datasource) を参照ください。

```properties
quarkus.datasource.db-kind=postgresql
quarkus.datasource.username=quarkus_test
quarkus.datasource.password=quarkus_test
quarkus.datasource.jdbc.url=jdbc:postgresql://localhost/quarkus_test
```

エクステンションは`db-kind`からダイアレクトを選びます。
対応している値は`h2`、`mariadb`、`mysql`、`oracle`、`postgresql`、`mssql`です。

これで`JdbcDatabase`のインスタンスをインジェクションできます。

```kotlin
@ApplicationScoped
class MessageService(private val database: JdbcDatabase) {

    fun list(): List<Message> {
        val m = Meta.message
        return database.runQuery {
            QueryDsl.from(m).orderBy(m.id)
        }
    }
}
```

### 名前付きデータソース {#named-datasource}

名前付きデータソースを定義すると、エクステンションはそれぞれに対して`JdbcDatabase`のBeanを生成します。

```properties
quarkus.datasource.inventory.db-kind=postgresql
quarkus.datasource.inventory.jdbc.url=jdbc:postgresql://localhost/inventory
```

インジェクションするには、`io.quarkus.agroal.DataSource`アノテーションで名前を指定します。

```kotlin
@ApplicationScoped
class InventoryService(
    @DataSource("inventory") private val database: JdbcDatabase,
) {
    // ...
}
```

## 設定プロパティ {#configuration-properties}

次のプロパティで、`JdbcDatabase`のBeanのデフォルトの実行時オプションを設定できます。
これらはクエリオプションで上書きできます。

| プロパティ | 説明 |
| --- | --- |
| `quarkus.komapper.batch-size` | INSERT、UPDATE、DELETEでバッチ更新を行う際のバッチサイズです。指定しない場合は`10`が使われます。 |
| `quarkus.komapper.fetch-size` | SELECT文発行時のフェッチサイズです。指定しない場合はドライバが決定します。 |
| `quarkus.komapper.max-rows` | SELECT文発行時の最大行数です。指定しない場合は制限されません。 |
| `quarkus.komapper.query-timeout` | クエリタイムアウトの秒数です。指定しない場合はタイムアウトしません。 |

名前付きデータソースの場合は、`quarkus.komapper`の後に名前を付けます。

```properties
quarkus.komapper.query-timeout=30
quarkus.komapper.inventory.batch-size=100
```

:::note
これらのプロパティはビルド時に固定されます。
変更するにはアプリケーションをビルドし直してください。
:::

## カスタマイズ {#customization}

`JdbcDatabase`のBeanをカスタマイズするには、次のいずれかの型のBeanを定義します。
定義したBeanはデフォルトのBeanの代わりに使われ、すべてのデータソースに適用されます。

- [`org.komapper.core.ClockProvider`](/ja/docs/reference/database-config/#clockprovider)
- [`org.komapper.core.ExecutionOptions`](/ja/docs/reference/database-config/#executionoptions)
- [`org.komapper.core.Logger`](/ja/docs/reference/database-config/#logger)
- [`org.komapper.core.LoggerFacade`](/ja/docs/reference/database-config/#loggerfacade)
- [`org.komapper.core.StatementInspector`](/ja/docs/reference/database-config/#statementinspector)
- [`org.komapper.core.StatisticManager`](/ja/docs/reference/database-config/#statisticmanager)
- `org.komapper.quarkus.jdbc.DataSourceResolver`: データソース名に対応する`javax.sql.DataSource`を返します

例えば、次のクラスは時計とデフォルトの実行時オプションを設定します。

```kotlin
@Singleton
class KomapperBeans {

    @Produces
    @Singleton
    fun clockProvider(): ClockProvider = DefaultClockProvider(Clock.systemUTC())

    @Produces
    @Singleton
    fun executionOptions() = ExecutionOptions(batchSize = 50, suppressLogging = true)
}
```

同じ値を`ExecutionOptions`のBeanと[設定プロパティ](#configuration-properties)の両方で指定した場合は、
設定プロパティが使われます。

## トランザクション {#transaction}

KomapperはQuarkusのトランザクションマネージャを使います。トランザクションを制御する方法は2つあります。

宣言的に制御するには、`jakarta.transaction.Transactional`アノテーションを使います。

```kotlin
@ApplicationScoped
class MessageService(private val database: JdbcDatabase) {

    @Transactional
    fun add(text: String): Message {
        val m = Meta.message
        return database.runQuery {
            QueryDsl.insert(m).single(Message(text = text))
        }
    }
}
```

プログラムで制御するには、`withTransaction`関数を使います。

```kotlin
@ApplicationScoped
class MessageService(private val database: JdbcDatabase) {

    fun add(text: String): Message = database.withTransaction {
        val m = Meta.message
        database.runQuery {
            QueryDsl.insert(m).single(Message(text = text))
        }
    }
}
```

2つの方法は組み合わせられます。
すでにトランザクションが開始されている場合、`withTransaction`はデフォルトでそのトランザクションに参加します。
`withTransaction`ブロックの中で使える関数については [トランザクション](/ja/docs/reference/transaction/) を参照ください。

:::caution
Quarkusでは、`withTransaction`に渡した`IsolationLevel`や`ReadOnly`などのトランザクションプロパティは
トランザクションに反映されません。
分離レベルを変更するには、データソースの`quarkus.datasource.jdbc.transaction-isolation-level`を設定してください。
:::

## ロギング {#logging}

KomapperのログはQuarkusのロギングシステムに出力されます。
[ログカテゴリ](/ja/docs/reference/logging/#log-category)のレベルをapplication.propertiesに設定してください。
例えば、SQLを出力するには次のように記述します。

```properties
quarkus.log.category."org.komapper.Sql".level=DEBUG
```

引数を埋め込んだSQLを出力するには、`min-level`も設定します。
Quarkusはデフォルトで、TRACEレベルのログをビルド時に取り除くためです。

```properties
quarkus.log.category."org.komapper.SqlWithArgs".min-level=TRACE
quarkus.log.category."org.komapper.SqlWithArgs".level=TRACE
```

トランザクションはQuarkusが管理するため、`org.komapper.Transaction`カテゴリのログは出力されません。
