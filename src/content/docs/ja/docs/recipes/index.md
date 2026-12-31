---
title: "レシピ"
description: "よくある用途の短いコード例"
---

## 概要 {#overview}

よくある用途の短いコード例と、その使いどころを説明します。
各機能の詳細は、リンク先のリファレンスを参照してください。
アプリケーション全体を動かしたい場合は[サンプルアプリケーション](/ja/docs/examples/)を参照してください。

コード例では、次のエンティティクラスとメタモデルを使います。
`db`は`JdbcDatabase`のインスタンスです。
`R2dbcDatabase`でも同じクエリを書けますが、実行はsuspend関数の中で行います。

```kotlin
@KomapperEntity
data class Department(
    @KomapperId @KomapperAutoIncrement
    val id: Int = 0,
    val name: String,
)

@KomapperEntity
data class Employee(
    @KomapperId @KomapperAutoIncrement
    val id: Int = 0,
    val name: String,
    val salary: BigDecimal,
    val managerId: Int? = null,
    val departmentId: Int,
    @KomapperVersion
    val version: Int = 0,
)

val d = Meta.department
val e = Meta.employee
```

コメント内のSQLは、H2 Database Engine向けに生成されるものです。
`first`、`count`、`avg`、`desc`などは拡張関数やトップレベル関数です。
`org.komapper.core.dsl.query`または`org.komapper.core.dsl.operator`からインポートしてください。

## 検索 {#search}

### 任意の条件で検索する {#search-optional}

検索フォームのように、一部の項目が入力されないことがある場合に使います。
引数が`null`の比較演算子はSQLに含まれないため、項目ごとに`if`を書く必要はありません。

```kotlin
data class EmployeeCriteria(
    val name: String? = null,
    val minSalary: BigDecimal? = null,
    val departmentIds: List<Int> = emptyList(),
)

fun searchEmployees(criteria: EmployeeCriteria): Query<List<Employee>> =
    QueryDsl.from(e).where {
        e.name contains criteria.name
        e.salary greaterEq criteria.minSalary
        if (criteria.departmentIds.isNotEmpty()) {
            e.departmentId inList criteria.departmentIds
        }
    }.orderBy(e.id)

val employees = db.runQuery(searchEmployees(EmployeeCriteria(name = "a", departmentIds = listOf(1, 2))))
/*
select t0_.id, t0_.name, t0_.salary, t0_.manager_id, t0_.department_id, t0_.version from employee as t0_ where t0_.name like ? escape ? and t0_.department_id in (?, ?) order by t0_.id asc
*/
```

この呼び出しでは`minSalary`が`null`なので、SQLに`salary`の条件は含まれません。
空のリストは無視されないため、リストは上の例のように`isNotEmpty`で確認してください。
詳細は[演算子の選び方](#search-operators)を参照してください。

### 条件を再利用する {#search-reuse}

複数のクエリで同じ条件を使うには、条件を`WhereDeclaration`として定義します。
宣言は`and`関数や`or`関数で組み合わせられます。

```kotlin
val highlyPaid: WhereDeclaration = { e.salary greaterEq BigDecimal(4000) }
val inSales: WhereDeclaration = { e.departmentId eq 1 }

val employees = db.runQuery {
    QueryDsl.from(e).where(highlyPaid.or(inSales))
}
/*
select t0_.id, t0_.name, t0_.salary, t0_.manager_id, t0_.department_id, t0_.version from employee as t0_ where t0_.salary >= ? or (t0_.department_id = ?)
*/
```

詳細は[宣言](/ja/docs/reference/query/querydsl/expression/#declaration)を参照してください。

### 演算子の選び方 {#search-operators}

| 目的 | 演算子 | 注意点 |
|---|---|---|
| 値がない行を探す | `isNull` | `eq null`は`is null`になりません。条件が省かれ、すべての行が一致します |
| ユーザーが入力した文字列を探す | `contains`、`startsWith`、`endsWith` | 引数の`%`と`_`はエスケープされ、文字そのものとして扱われます |
| 自分で書いたパターンで探す | `like` | 引数の`%`と`_`はワイルドカードになります |
| 複数の値のどれかに一致させる | `inList` | 空のリストは`in (null)`になり、どの行にも一致しません |
| 複数の値を除外する | `notInList` | 空のリストは`not in (null)`になり、こちらもどの行にも一致しません。リストが空なら条件を省いてください |
| 関連する行の有無を調べる | `exists`、`notExists` | 結合と違い、結果の行が重複しません |

値が`null`のときに`null`の行を検索したい場合は、分岐を書きます。

```kotlin
QueryDsl.from(e).where {
    if (managerId == null) e.managerId.isNull() else e.managerId eq managerId
}
```

すべての演算子は[式](/ja/docs/reference/query/querydsl/expression/)を参照してください。

### 関連する行の条件で検索する {#search-exists}

給与の高い従業員がいる部署を探すには、`exists`にサブクエリを渡します。

```kotlin
val departments = db.runQuery {
    QueryDsl.from(d).where {
        exists {
            QueryDsl.from(e).where {
                e.departmentId eq d.id
                e.salary greaterEq BigDecimal(5000)
            }
        }
    }
}
/*
select t0_.id, t0_.name from department as t0_ where exists (select t1_.id, t1_.name, t1_.salary, t1_.manager_id, t1_.department_id, t1_.version from employee as t1_ where t1_.department_id = t0_.id and t1_.salary >= ?)
*/
```

## ページング {#pagination}

### 総件数付きのページ {#pagination-offset}

ページ番号で移動する画面では、`offset`と`limit`を使います。
`orderBy`には必ず一意なカラムを含めてください。含めない場合、行の順序は保証されません。
次の例では、ページを取得するクエリと総件数を取得するクエリを`zip`で組み合わせています。

```kotlin
data class Page<T>(val items: List<T>, val total: Long)

fun findPage(page: Int, size: Int): Query<Page<Employee>> {
    val all = QueryDsl.from(e)
    val items = all.orderBy(e.id).offset(page * size).limit(size)
    val total = all.select(count())
    return items.zip(total).map { (list, count) -> Page(list, count ?: 0) }
}

val page = db.withTransaction {
    db.runQuery(findPage(page = 1, size = 20))
}
/*
select t0_.id, t0_.name, t0_.salary, t0_.manager_id, t0_.department_id, t0_.version from employee as t0_ order by t0_.id asc offset ? rows fetch first ? rows only
select count(*) from employee as t0_
*/
```

2つのクエリは別々に実行されます。
その間に他のトランザクションが行を追加または削除すると、ページの内容と件数が合わないことがあります。

### 最後の行より後のページ {#pagination-keyset}

`offset`では、データベースが読み飛ばす行もすべて読むため、後ろのページほど遅くなります。
無限スクロールや、大きなテーブルを分割して処理する場合は、代わりに前のページの最後の行の値を渡します。

```kotlin
fun findAfter(lastSalary: BigDecimal, lastId: Int, size: Int): Query<List<Employee>> =
    QueryDsl.from(e).where {
        e.salary less lastSalary
        or {
            e.salary eq lastSalary
            e.id greater lastId
        }
    }.orderBy(e.salary.desc(), e.id).limit(size)
/*
select t0_.id, t0_.name, t0_.salary, t0_.manager_id, t0_.department_id, t0_.version from employee as t0_ where t0_.salary < ? or (t0_.salary = ? and t0_.id > ?) order by t0_.salary desc, t0_.id asc fetch first ? rows only
*/
```

条件は、`orderBy`のカラムと並び順に合わせる必要があります。
それらのカラムにインデックスがあれば、データベースは必要な位置から読み始められます。

## 関連 {#relationships}

Komapperに遅延ロードはありません。
関連するエンティティのうちどれを取得するかは、クエリごとに指定します。

### 結合で関連を取得する {#relationships-join}

`includeAll`を呼び出すと、結合したすべてのテーブルのエンティティを1回のクエリで取得できます。
結果は`EntityStore`で、関連を`Map`として取り出せます。

```kotlin
val store: EntityStore = db.runQuery {
    QueryDsl.from(d)
        .leftJoin(e) { d.id eq e.departmentId }
        .orderBy(d.id, e.id)
        .includeAll()
}

val departmentEmployees: Map<Department, Set<Employee>> = store.oneToMany(d, e)
for (department in store[d]) {
    val employees = departmentEmployees[department].orEmpty()
    println("${department.name}: ${employees.map { it.name }}")
}
/*
select t0_.id, t0_.name, t1_.id, t1_.name, t1_.salary, t1_.manager_id, t1_.department_id, t1_.version from department as t0_ left outer join employee as t1_ on (t0_.id = t1_.department_id) order by t0_.id asc, t1_.id asc
*/
```

従業員のいない部署も含めるには`leftJoin`、除くには`innerJoin`を使います。
[Association API](/ja/docs/reference/association/)を使うと、関連をたどる関数を生成して、より短く書けます。

### 2回目のクエリで関連を取得する {#relationships-second-query}

`limit`が数えるのは部署の数ではなく、結合後の行数です。
1ページ分の部署とその全従業員を取得するには、従業員を2回目のクエリで取得します。

```kotlin
val departments = db.runQuery {
    QueryDsl.from(d).orderBy(d.id).limit(20)
}
val employeesByDepartmentId = db.runQuery {
    QueryDsl.from(e).where { e.departmentId inList departments.map { it.id } }
}.groupBy { it.departmentId }

for (department in departments) {
    val employees = employeesByDepartmentId[department.id].orEmpty()
    println("${department.name}: ${employees.map { it.name }}")
}
/*
select t0_.id, t0_.name from department as t0_ order by t0_.id asc fetch first ? rows only
select t0_.id, t0_.name, t0_.salary, t0_.manager_id, t0_.department_id, t0_.version from employee as t0_ where t0_.department_id in (?, ?)
*/
```

部署の数にかかわらず、実行されるクエリは2回です。

### 同じテーブルを結合する {#relationships-self-join}

1つのクエリで同じテーブルを2回使うには、`clone`で別のメタモデルを作ります。

```kotlin
val manager = Meta.employee.clone(table = "employee")

val names: List<Pair<String?, String?>> = db.runQuery {
    QueryDsl.from(e)
        .leftJoin(manager) { e.managerId eq manager.id }
        .orderBy(e.id)
        .select(e.name, manager.name)
}
/*
select t0_.name, t1_.name from employee as t0_ left outer join employee as t1_ on (t0_.manager_id = t1_.id) order by t0_.id asc
*/
```

## 集計 {#aggregation}

`groupBy`、`having`、集約関数を組み合わせます。

```kotlin
val summaries = db.runQuery {
    QueryDsl.from(d)
        .innerJoin(e) { d.id eq e.departmentId }
        .groupBy(d.name)
        .having { count(e.id) greaterEq 2L }
        .orderBy(d.name)
        .select(d.name, count(), avg(e.salary))
}
for ((name, count, average) in summaries) {
    println("$name: $count employees, average salary $average")
}
/*
select t0_.name, count(*), avg(t1_.salary) from department as t0_ inner join employee as t1_ on (t0_.id = t1_.department_id) group by t0_.name having count(t1_.id) >= ? order by t0_.name asc
*/
```

結果は、2カラムなら`Pair`、3カラムなら`Triple`、4カラム以上なら`Record`です。
詳細は[select](/ja/docs/reference/query/querydsl/select/#select)を参照してください。

## 手書きのSQL {#sql-template}

データベース固有の構文や長い帳票用のクエリなど、クエリのDSLで表しにくい場合はSQLテンプレートを使います。
テンプレートには条件を書くことができ、値はバインド変数として渡されます。

```kotlin
@KomapperEntity
@KomapperProjection
data class DepartmentSummary(
    @KomapperId
    val name: String,
    val employeeCount: Long,
    val averageSalary: BigDecimal,
)

val sql = """
    select d.name, count(*) as employee_count, avg(e.salary) as average_salary
    from department d inner join employee e on d.id = e.department_id
    where
    /*%if minSalary != null */
        e.salary >= /* minSalary */0
    /*%end*/
    group by d.name
    order by d.name
""".trimIndent()

val summaries: List<DepartmentSummary> = db.runQuery {
    QueryDsl.fromTemplate(sql)
        .bind("minSalary", BigDecimal(4000))
        .selectAsDepartmentSummary(ProjectionType.NAME)
}
/*
select d.name, count(*) as employee_count, avg(e.salary) as average_salary
from department d inner join employee e on d.id = e.department_id
where
    e.salary >= ?
group by d.name
order by d.name
*/
```

`minSalary`が`null`の場合は、条件が`where`キーワードごと取り除かれます。
`selectAsDepartmentSummary`関数は`@KomapperProjection`によって生成されます。
詳細は[TEMPLATE](/ja/docs/reference/query/querydsl/template/)を参照してください。

## 更新とトランザクション {#transactions}

### トランザクション内で読み取って更新する {#transactions-update}

エンティティは不変なので、変更したコピーをクエリに渡します。

```kotlin
val updated = db.withTransaction {
    val bob = db.runQuery {
        QueryDsl.from(e).where { e.name eq "Bob" }.first()
    }
    db.runQuery {
        QueryDsl.update(e).single(bob.copy(salary = bob.salary + BigDecimal(500)))
    }
}
/*
select t0_.id, t0_.name, t0_.salary, t0_.manager_id, t0_.department_id, t0_.version from employee as t0_ where t0_.name = ?
update employee set name = ?, salary = ?, manager_id = ?, department_id = ?, version = ? + 1 where id = ? and version = ?
*/
```

ブロック内で例外がスローされると、トランザクションはロールバックされます。
`withTransaction`を使わない場合は、クエリごとにコミットされます。
伝播や分離レベルは[トランザクション](/ja/docs/reference/transaction/)を参照してください。

### 同時更新に対処する {#transactions-optimistic-lock}

エンティティクラスに`@KomapperVersion`のプロパティがあると、読み取った後に行が変更されていた場合に更新が失敗します。

```kotlin
try {
    db.runQuery { QueryDsl.update(e).single(employee) }
} catch (ex: OptimisticLockException) {
    // Another transaction has updated or deleted the row
}
```

ユーザーにエラーを表示するか、行を読み直して再試行してください。
競合が頻繁に起きる場合は、[forUpdate](/ja/docs/reference/query/querydsl/select/#forupdate)で行をロックしながら読み取ります。

### 多くの行をまとめて更新する {#transactions-bulk}

多くの行を同じように変更する場合は、エンティティを1件ずつ読み取らずに`set`と`where`を使います。
戻り値は更新された行数です。

```kotlin
val count: Long = db.runQuery {
    QueryDsl.update(e)
        .set { e.salary eq e.salary * BigDecimal("1.1") }
        .where { e.departmentId eq 1 }
}
/*
update employee as t0_ set salary = (t0_.salary * ?), version = version + 1 where t0_.department_id = ?
*/
```
