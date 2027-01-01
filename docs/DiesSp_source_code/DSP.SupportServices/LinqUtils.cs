using System;
using System.Collections.Generic;
using System.Linq;
// ReSharper disable PossibleMultipleEnumeration
// ReSharper disable UnusedMember.Global

namespace DSP.SupportServices
{
  public static class LinqUtils
  {
    private static void Check<TSource>(IEnumerable<TSource> source)
    {
      if (null == source)
        throw new ArgumentNullException(nameof(source), "Null source in MinOrDefault or MaxOrDefault method");
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of nullable System.Decimal values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Decimal values to determine the minimum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Decimal> in C# or Nullable(Of Decimal) in Visual
    //     Basic that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static decimal? MinOrDefault(this IEnumerable<decimal?> source, decimal? @default=default)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of System.Decimal values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Decimal values to determine the minimum value of.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static decimal MinOrDefault(this IEnumerable<decimal> source, decimal @default = decimal.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of nullable System.Double values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Double values to determine the minimum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Double> in C# or Nullable(Of Double) in Visual Basic
    //     that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static double? MinOrDefault(this IEnumerable<double?> source, double? @default=default)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of System.Double values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Double values to determine the minimum value of.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static double MinOrDefault(this IEnumerable<double> source, double @default = double.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of nullable System.Single values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Single values to determine the minimum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Single> in C# or Nullable(Of Single) in Visual Basic
    //     that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static float? MinOrDefault(this IEnumerable<float?> source, float? @default = default)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of System.Single values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Single values to determine the minimum value of.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static float MinOrDefault(this IEnumerable<float> source, float @default = float.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of nullable System.Int32 values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Int32 values to determine the minimum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Int32> in C# or Nullable(Of Int32) in Visual Basic
    //     that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static int? MinOrDefault(this IEnumerable<int?> source, int? @default = default)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of System.Int32 values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Int32 values to determine the minimum value of.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static int MinOrDefault(this IEnumerable<int> source, int @default = int.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of nullable System.Int64 values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Int64 values to determine the minimum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Int64> in C# or Nullable(Of Int64) in Visual Basic
    //     that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static uint? MinOrDefault(this IEnumerable<uint?> source, uint? @default = default)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum System.UInt32 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static uint MinOrDefault(this IEnumerable<uint> source, uint @default = uint.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of nullable System.Int64 values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Int64 values to determine the minimum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Int64> in C# or Nullable(Of Int64) in Visual Basic
    //     that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static long? MinOrDefault(this IEnumerable<long?> source, long? @default = default)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of System.Int64 values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Int64 values to determine the minimum value of.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static long MinOrDefault(this IEnumerable<long> source, long @default = long.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Returns the minimum value in a sequence of System.DateTime values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Int64 values to determine the minimum value of.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static DateTime MinOrDefault(this IEnumerable<DateTime> source, DateTime @default)
    {
      Check(source);
      return source.Any() ? source.Min() : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum nullable System.Decimal value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The value of type Nullable<Decimal> in C# or Nullable(Of Decimal) in Visual
    //     Basic that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    public static decimal MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, decimal?> selector, decimal @default = decimal.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector)??@default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum System.Decimal value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static decimal MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, decimal> selector, decimal @default = decimal.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector) : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum nullable System.Double value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The value of type Nullable<Double> in C# or Nullable(Of Double) in Visual
    //     Basic that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    public static double MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, double?> selector, double @default = double.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector)??@default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum System.Double value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static double MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, double> selector, double @default = double.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector) : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum nullable System.Single value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The value of type Nullable<Single> in C# or Nullable(Of Single) in Visual
    //     Basic that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    public static float MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, float?> selector, float @default = float.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector)??@default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum System.Single value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static float MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, float> selector, float @default = float.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector) : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum nullable System.Int32 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The value of type Nullable<Int32> in C# or Nullable(Of Int32) in Visual Basic
    //     that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    public static int MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, int?> selector, int @default = int.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector)??@default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum System.Int32 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static int MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, int> selector, int @default = int.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector) : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum System.UInt32 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static uint MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, uint> selector, uint @default = uint.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector) : @default;
    }
    public static uint MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, uint?> selector, uint @default=uint.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector)??@default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum nullable System.Int64 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The value of type Nullable<Int64> in C# or Nullable(Of Int64) in Visual Basic
    //     that corresponds to the minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    public static long MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, long?> selector, long @default = long.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector)??@default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum System.Int64 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static long MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, long> selector, long @default = long.MaxValue)
    {
      Check(source);
      return source.Any() ? source.Min(selector) : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     minimum System.DateTime value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the minimum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The minimum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static DateTime MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, DateTime> selector, DateTime @default)
    {
      Check(source);
      return source.Any() ? source.Min(selector) : @default;
    }
    public static DateTime MinOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, DateTime?> selector, DateTime @default)
    {
      Check(source);
      return source.Any() ? source.Min(selector) ?? @default : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of nullable System.Decimal values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Decimal values to determine the maximum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Decimal> in C# or Nullable(Of Decimal) in Visual
    //     Basic that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static decimal? MaxOrDefault(this IEnumerable<decimal?> source, decimal? @default = default)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of System.Decimal values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Decimal values to determine the maximum value of.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static decimal MaxOrDefault(this IEnumerable<decimal> source, decimal @default = decimal.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of nullable System.Double values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Double values to determine the maximum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Double> in C# or Nullable(Of Double) in Visual Basic
    //     that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static double? MaxOrDefault(this IEnumerable<double?> source, double? @default = default)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of System.Double values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Double values to determine the maximum value of.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static double MaxOrDefault(this IEnumerable<double> source, double @default = double.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of nullable System.Single values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Single values to determine the maximum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Single> in C# or Nullable(Of Single) in Visual Basic
    //     that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static float? MaxOrDefault(this IEnumerable<float?> source, float? @default = default)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of System.Single values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Single values to determine the maximum value of.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static float MaxOrDefault(this IEnumerable<float> source, float @default = float.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of nullable System.Int32 values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Int32 values to determine the maximum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Int32> in C# or Nullable(Of Int32) in Visual Basic
    //     that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static int? MaxOrDefault(this IEnumerable<int?> source, int? @default = default)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of System.Int32 values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Int32 values to determine the maximum value of.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static int MaxOrDefault(this IEnumerable<int> source, int @default = int.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of nullable System.Int64 values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Int64 values to determine the maximum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Int64> in C# or Nullable(Of Int64) in Visual Basic
    //     that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static uint? MaxOrDefault(this IEnumerable<uint?> source, uint? @default = default)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum System.UInt32 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static uint MaxOrDefault(this IEnumerable<uint> source, uint @default = uint.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of nullable System.Int64 values.
    //
    // Parameters:
    //   source:
    //     A sequence of nullable System.Int64 values to determine the maximum value
    //     of.
    //
    // Returns:
    //     A value of type Nullable<Int64> in C# or Nullable(Of Int64) in Visual Basic
    //     that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    public static long? MaxOrDefault(this IEnumerable<long?> source, long? @default = default)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of System.Int64 values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Int64 values to determine the maximum value of.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static long MaxOrDefault(this IEnumerable<long> source, long @default = long.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Returns the maximum value in a sequence of System.DateTime values.
    //
    // Parameters:
    //   source:
    //     A sequence of System.Int64 values to determine the maximum value of.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static DateTime MaxOrDefault(this IEnumerable<DateTime> source, DateTime @default)
    {
      Check(source);
      return source.Any() ? source.Max() : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum nullable System.Decimal value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The value of type Nullable<Decimal> in C# or Nullable(Of Decimal) in Visual
    //     Basic that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    public static decimal MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, decimal?> selector, decimal @default = decimal.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) ?? @default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum System.Decimal value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static decimal MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, decimal> selector, decimal @default = decimal.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum nullable System.Double value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The value of type Nullable<Double> in C# or Nullable(Of Double) in Visual
    //     Basic that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    public static double MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, double?> selector, double @default = double.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) ?? @default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum System.Double value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static double MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, double> selector, double @default = double.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum nullable System.Single value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The value of type Nullable<Single> in C# or Nullable(Of Single) in Visual
    //     Basic that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    public static float MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, float?> selector, float @default = float.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) ?? @default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum System.Single value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static float MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, float> selector, float @default = float.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum nullable System.Int32 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The value of type Nullable<Int32> in C# or Nullable(Of Int32) in Visual Basic
    //     that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    public static int MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, int?> selector, int @default = int.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) ?? @default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum System.Int32 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static int MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, int> selector, int @default = int.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum System.UInt32 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static uint MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, uint> selector, uint @default = uint.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) : @default;
    }
    public static uint MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, uint?> selector, uint @default = uint.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) ?? @default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum nullable System.Int64 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The value of type Nullable<Int64> in C# or Nullable(Of Int64) in Visual Basic
    //     that corresponds to the maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    public static long MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, long?> selector, long @default = long.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) ?? @default : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum System.Int64 value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static long MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, long> selector, long @default = long.MinValue)
    {
      Check(source);
      return source.Any() ? source.Max(selector) : @default;
    }

    //
    // Summary:
    //     Invokes a transform function on each element of a sequence and returns the
    //     maximum System.DateTime value.
    //
    // Parameters:
    //   source:
    //     A sequence of values to determine the maximum value of.
    //
    //   selector:
    //     A transform function to apply to each element.
    //
    // Type parameters:
    //   TSource:
    //     The type of the elements of source.
    //
    // Returns:
    //     The maximum value in the sequence.
    //
    // Exceptions:
    //   System.ArgumentNullException:
    //     source or selector is null.
    //
    //   System.InvalidOperationException:
    //     source contains no elements.
    public static DateTime MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, DateTime> selector, DateTime @default)
    {
      Check(source);
      return source.Any() ? source.Max(selector) : @default;
    }
    public static DateTime MaxOrDefault<TSource>(this IEnumerable<TSource> source, Func<TSource, DateTime?> selector, DateTime @default)
    {
      Check(source);
      return source.Any() ? source.Max(selector) ?? @default : @default;
    }

    public static IEnumerable<TSource> Add<TSource>(this IEnumerable<TSource> source, params TSource[] values)
    {
      Check(source);
      return source.Concat(values);
    }

  }
}
// ReSharper restore PossibleMultipleEnumeration
