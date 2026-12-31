---
title: "Recipes"
description: "Short code examples for common use cases"
---

## Overview {#overview}

This page shows short code examples for common use cases and explains when to use them.
For the details of each feature, follow the links to the reference.
To run complete applications, see [Examples](/docs/examples/).

The examples use the following entity classes and metamodels.
`db` is an instance of `JdbcDatabase`.
With `R2dbcDatabase`, you can write the same queries, and you run them in a suspending function.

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

The SQL in the comments is the SQL for H2 Database Engine.
Functions such as `first`, `count`, `avg`, and `desc` are extension or top-level functions.
Import them from `org.komapper.core.dsl.query` or `org.komapper.core.dsl.operator`.

## Search {#search}

### Search with optional conditions {#search-optional}

Use this for a search form in which the user may leave some fields empty.
A comparison operator whose argument is `null` is left out of the SQL, so you do not need an `if` for each field:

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

`minSalary` is `null` in this call, so the SQL has no condition on `salary`.
Check a list with `isNotEmpty` as above, because an empty list is not ignored.
See [How to choose operators](#search-operators).

### Reuse conditions {#search-reuse}

Define a condition as a `WhereDeclaration` to share it between queries.
Combine declarations with the `and` and `or` functions:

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

See [Declarations](/docs/reference/query/querydsl/expression/#declaration) for details.

### How to choose operators {#search-operators}

| Purpose | Operator | Notes |
|---|---|---|
| Find rows with no value | `isNull` | `eq null` does not become `is null`. The condition is left out, and all rows match |
| Find text entered by a user | `contains`, `startsWith`, `endsWith` | `%` and `_` in the argument are escaped and match literally |
| Find text with your own pattern | `like` | `%` and `_` in the argument are wildcards |
| Match one of several values | `inList` | An empty list becomes `in (null)` and matches no rows |
| Exclude several values | `notInList` | An empty list becomes `not in (null)` and also matches no rows, so leave out the condition when the list is empty |
| Check whether related rows exist | `exists`, `notExists` | Does not return duplicate rows, unlike a join |

If a value may be `null` and you want to search for `null` in that case, write the branch yourself:

```kotlin
QueryDsl.from(e).where {
    if (managerId == null) e.managerId.isNull() else e.managerId eq managerId
}
```

See [Expressions](/docs/reference/query/querydsl/expression/) for all operators.

### Search by related rows {#search-exists}

To find the departments that have an employee with a high salary, use `exists` with a subquery:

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

## Pagination {#pagination}

### Pages with a total count {#pagination-offset}

Use `offset` and `limit` when the user moves between numbered pages.
Always specify `orderBy` with a unique column, because the order of rows is otherwise not guaranteed.
The following example combines the query for the page and the query for the total count with `zip`:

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

The two queries run separately.
If other transactions add or delete rows in between, the page and the count may not agree.

### Pages after the last row {#pagination-keyset}

With `offset`, the database reads and discards all the skipped rows, so later pages become slower.
For infinite scrolling or for processing a large table in parts,
pass the values of the last row of the previous page instead:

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

The condition must match the columns and directions in `orderBy`.
An index on those columns lets the database start reading at the right position.

## Relationships {#relationships}

Komapper has no lazy loading.
You decide which related entities to fetch in each query.

### Fetch related entities with a join {#relationships-join}

Call `includeAll` to get the entities of all joined tables in one query.
The result is an `EntityStore`, from which you get the relationships as a `Map`:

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

Use `leftJoin` to keep departments that have no employees, and `innerJoin` to leave them out.
The [Association API](/docs/reference/association/) can generate functions that make this navigation shorter.

### Fetch related entities with a second query {#relationships-second-query}

`limit` counts the joined rows, not the departments.
To get a page of departments with all their employees, fetch the employees with a second query:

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

This runs two queries regardless of the number of departments.

### Join a table to itself {#relationships-self-join}

To use the same table twice in a query, create another metamodel with `clone`:

```kotlin
val manager = Meta.employee.clone()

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

## Aggregation {#aggregation}

Combine `groupBy`, `having`, and the aggregate functions:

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

Up to three columns are returned as a `Pair` or `Triple`, and four or more as a `Record`.
See [select](/docs/reference/query/querydsl/select/#select) for details.

## Hand-written SQL {#sql-template}

Use a SQL template when a query is hard to express in the Query DSL,
such as one with database-specific syntax or a long report query.
Templates can have conditions, and the values are passed as bind variables:

```kotlin
@KomapperProjection
data class DepartmentSummary(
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

If `minSalary` is `null`, the condition is removed together with the `where` keyword.
`@KomapperProjection` generates the `selectAsDepartmentSummary` function.
The class that receives the result does not have to be an entity class.
See [TEMPLATE](/docs/reference/query/querydsl/template/) for details.

## Updates and transactions {#transactions}

### Read and update in a transaction {#transactions-update}

Entities are immutable, so pass a modified copy to the query:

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

If an exception is thrown in the block, the transaction is rolled back.
Without `withTransaction`, each query is committed separately.
See [Transactions](/docs/reference/transaction/) for propagation and isolation levels.

### Handle concurrent updates {#transactions-optimistic-lock}

If the entity class has a `@KomapperVersion` property, an update fails when the row has changed since it was read:

```kotlin
try {
    db.runQuery { QueryDsl.update(e).single(employee) }
} catch (ex: OptimisticLockException) {
    // Another transaction has updated or deleted the row
}
```

Show an error to the user, or read the row again and retry.
When conflicts are frequent, lock the row while reading it with
[forUpdate](/docs/reference/query/querydsl/select/#forupdate).

### Update many rows at once {#transactions-bulk}

To change many rows in the same way, use `set` and `where` instead of reading each entity.
The return value is the number of updated rows:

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
