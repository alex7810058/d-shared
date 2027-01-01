using System;

namespace DAL
{
  public interface IDbQueryBuilder
  {
    string BuildWhereClause(object o);
    string BuildWhereClause(Type objType, object keyValue);
    string BuildWhereClause(Type childType, object foreignKeyValue, int foreignKeyInstance);
    DbQuery BuildUpdQuery(object o, bool? toInsert);
    string BuildSelQuery(Type objType, string filter, string order, bool distinct);
    string BuildSelQuery(Type childType, object foreignKeyValue, int foreignKeyInstance, string order, bool distinct);
    string BuildDelQuery(Type objType, string filter);
    string BuildDelQuery(Type childType, object foreignKeyValue, int foreignKeyInstance);
  }
}