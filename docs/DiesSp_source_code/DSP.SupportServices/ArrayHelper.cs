using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;

namespace DSP.SupportServices
{
  public static unsafe class ArrayHelper
  {
    #region Conversions
    // преобразование в массив double
    public static double[] ToDoubles(this float[] first, int sourceStart, int length, Func<int, double[]> allocator)
    {
      Debug.Assert(null != allocator);

      CheckSource(first);
      length = GetValidLength(first, sourceStart, length);
      if (0 == length) return new double[0];
      var doubles = allocator(length);
      fixed (double* pd = doubles) {
        var p = pd;
        var sourceEnd = sourceStart + length;
        for (var i = sourceStart; i < sourceEnd; i++, p++) {
          *p = first[i];
        }
      }
      return doubles;
    }

    public static double[] ToDoubles(this float[] first)
    {
      return ToDoubles(first, 0, first.Length, sz => new double[sz]);
    }

    // преобразование в массив float
    public static float[] ToSingles(this byte[] bytes, int sourceStart, int length, Func<int, float[]> allocator)
    {
      Debug.Assert(null != bytes);
      const int itemSize = sizeof(float);
      length = GetValidLength(bytes, sourceStart, length);
      length /= itemSize;
      length *= itemSize;
      var values = allocator(length / itemSize);
      fixed (float* pf = values)
        Marshal.Copy(bytes, sourceStart, (IntPtr)pf, length);
      return values;
    }
    public static float[] ToSingles(this byte[] bytes)
    {
      return ToSingles(bytes, 0, bytes.Length, size => new float[size]);
    }

    public static float[] ToSingles(this double[] doubles, int sourceStart, int length, Func<int, float[]> allocator)
    {
      Debug.Assert(null != doubles);
      length = GetValidLength(doubles, sourceStart, length);
      if (0 == length) return new float[0];
      var values = allocator(length);
      fixed (float* pf = values) {
        var p = pf;
        var sourceEnd = sourceStart + length;
        for (var i = sourceStart; i < sourceEnd; i++, p++) {
          *p = (float)doubles[i];
        }
      }
      return values;
    }
    public static float[] ToSingles(this double[] doubles)
    {
      return ToSingles(doubles, 0, doubles.Length, size => new float[size]);
    }

    // преобразование в массив short
    public static short[] ToInt16(this byte[] bytes, int sourceStart, int length, Func<int, short[]> allocator)
    {
      Debug.Assert(null != bytes);
      const int itemSize = sizeof(short);
      length = GetValidLength(bytes, sourceStart, length);
      length /= itemSize;
      length *= itemSize;
      var values = allocator(length / itemSize);
      fixed (short* pf = values)
        Marshal.Copy(bytes, sourceStart, (IntPtr)pf, length);
      return values;
    }
    public static short[] ToInt16(this byte[] bytes)
    {
      return ToInt16(bytes, 0, bytes.Length, size => new short[size]);
    }

    // преобразование в массив ushort
    public static ushort[] ToUInt16(this byte[] bytes, int sourceStart, int length, Func<int, ushort[]> allocator)
    {
      Debug.Assert(null != bytes);
      const int itemSize = sizeof(ushort);
      length = GetValidLength(bytes, sourceStart, length);
      length /= itemSize;
      length *= itemSize;
      var values = allocator(length / itemSize);
      fixed (ushort* pf = values)
        Marshal.Copy(bytes, sourceStart, (IntPtr)pf, length);
      return values;
    }
    public static ushort[] ToUInt16(this byte[] bytes)
    {
      return ToUInt16(bytes, 0, bytes.Length, size => new ushort[size]);
    }

    // преобразование в массив байтов
    public static byte[] GetBytes(this double[] first, int sourceStart, int length, Func<int, byte[]> allocator)
    {
      Debug.Assert(null != allocator);

      CheckSource(first);
      length = GetValidLength(first, sourceStart, length);
      if (0 == length) return new byte[0];
      const int itemSize = sizeof(double);
      var bytes = allocator(length * itemSize);
      fixed (byte* pb = bytes)
        Marshal.Copy(first, sourceStart, (IntPtr)pb, length);
      return bytes;
    }

    // преобразование в массив байтов
    public static byte[] GetBytes(this float[] first, int sourceStart, int length, Func<int, byte[]> allocator)
    {
      CheckSource(first);
      const int itemSize = sizeof(float);
      length = GetValidLength(first, sourceStart, length);
      if (0 == length) return new byte[0];
      var bytes = allocator(length * itemSize);
      fixed (byte* pb = bytes)
        Marshal.Copy(first, sourceStart, (IntPtr)pb, length);
      return bytes;
    }
    public static byte[] GetBytes(this float[] first, int sourceStart, int length)
    {
      return GetBytes(first, sourceStart, length, size => new byte[size]);
    }
    public static byte[] GetBytes(this float[] first, Func<int, byte[]> allocator)
    {
      CheckSource(first);
      return GetBytes(first, 0, first.Length, allocator);
    }

    public static byte[] GetBytes(this float[] values)
    {
      CheckSource(values);
      var bytes = new byte[values.Length * sizeof(float)];
      fixed (byte* pb = bytes)
        Marshal.Copy(values, 0, (IntPtr)pb, values.Length);
      return bytes;
    }


    // преобразование в массив байтов
    public static byte[] GetBytes(this short[] first, int sourceStart, int length, Func<int, byte[]> allocator)
    {
      CheckSource(first);
      const int itemSize = sizeof(short);
      length = GetValidLength(first, sourceStart, length);
      if (0 == length) return new byte[0];
      var bytes = allocator(length * itemSize);
      fixed (byte* pb = bytes)
        Marshal.Copy(first, sourceStart, (IntPtr)pb, length);
      return bytes;
    }
    public static byte[] GetBytes(this short[] first, int sourceStart, int length)
    {
      return GetBytes(first, sourceStart, length, size => new byte[size]);
    }
    public static byte[] GetBytes(this short[] first, Func<int, byte[]> allocator)
    {
      CheckSource(first);
      return GetBytes(first, 0, first.Length, allocator);
    }
    public static byte[] GetBytes(this short[] first)
    {
      CheckSource(first);
      return GetBytes(first, 0, first.Length);
    }

    // преобразование в массив байтов
    public static byte[] GetBytes(this int[] first, int sourceStart, int length, Func<int, byte[]> allocator)
    {
      CheckSource(first);
      const int itemSize = sizeof(int);
      length = GetValidLength(first, sourceStart, length);
      if (0 == length) return new byte[0];
      var bytes = allocator(length * itemSize);
      fixed (byte* pb = bytes)
        Marshal.Copy(first, sourceStart, (IntPtr)pb, length);
      return bytes;
    }
    public static byte[] GetBytes(this int[] first, int sourceStart, int length)
    {
      return GetBytes(first, sourceStart, length, size => new byte[size]);
    }
    public static byte[] GetBytes(this int[] first, Func<int, byte[]> allocator)
    {
      CheckSource(first);
      return GetBytes(first, 0, first.Length, allocator);
    }
    public static byte[] GetBytes(this int[] first)
    {
      CheckSource(first);
      return GetBytes(first, 0, first.Length);
    }

    // преобразование в массив байтов типа, преобразуя элементы во float
    public static byte[] GetBytes4Float(this double[] first, int sourceStart, int length, Func<int, byte[]> allocator)
    {
      Debug.Assert(null != allocator);

      CheckSource(first);
      const int itemSize = sizeof(float);
      length = GetValidLength(first, sourceStart, length);
      if (0 == length) return new byte[0];
      var bytes = allocator(length * itemSize);
      fixed (byte* pb = bytes) {
        var p = pb;
        var sourceEnd = sourceStart + length;
        for (var i = sourceStart; i < sourceEnd; i++, p += itemSize) {
          *(float*)p = (float)first[i];
        }
      }
      return bytes;
    }
    public static byte[] GetBytes4Float(this double[] first)
    {
      return GetBytes4Float(first, 0, first.Length, size => new byte[size]);
    }

    #endregion

    #region Operations

    /// <summary>
    /// Добавляет значения элементов из second к значениям элементов из first
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="second">Массив слагаемых </param>
    /// <param name="startIdx">Начальный индекс в массиве слагаемых</param>
    /// <param name="length">Длина последовательности из массива слагаемых</param>
    /// <returns>Измененный массив</returns>
    public static double[] Plus(this double[] first, double[] second, int startIdx, int length)
    {
      CheckSource(first);
      CheckSource(second);
      startIdx = Math.Min(startIdx, second.Length);
      length = GetValidLength(first, startIdx, length);

      var dstIdx = 0;
      var endPos = startIdx + length;
      for (var i = startIdx; i < endPos; i++)
        first[dstIdx++] += second[i];
      return first;
    }
    /// <summary>
    /// Добавляет значения элементов из second к значениям элементов из first
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="second">Массив слагаемых </param>
    /// <returns>Измененный массив</returns>
    public static double[] Plus(this double[] first, double[] second)
    {
      CheckSource(second);
      return Plus(first, second, 0, second.Length);
    }

    /// <summary>
    /// Добавляет значения элементов из second к значениям элементов из first
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="second">Массив слагаемых </param>
    /// <param name="channelIdx">Индекс канала</param>
    /// <param name="startIdx">Начальный индекс в массиве слагаемых</param>
    /// <param name="length">Длина последовательности из массива слагаемых</param>
    /// <returns>Измененный массив</returns>
    public static double[,] Plus(this double[,] first, double[] second, int channelIdx, int startIdx, int length)
    {
      CheckSource(first);
      CheckSource(second);
      if (channelIdx < 0 || channelIdx >= first.GetLength(0))
        throw new ArgumentOutOfRangeException("channelIdx");

      startIdx = Math.Min(startIdx, second.Length);
      length = Math.Min(length, Math.Min(first.GetLength(channelIdx), second.Length - startIdx));
      var dstIdx = 0;
      var endPos = startIdx + length;
      for (var i = startIdx; i < endPos; i++)
        first[channelIdx, dstIdx++] += second[i];
      return first;
    }
    /// <summary>
    /// Добавляет значения элементов из second к значениям элементов из first
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="second">Массив слагаемых </param>
    /// <param name="channelIdx">Индекс канала</param>
    /// <returns>Измененный массив</returns>
    public static double[,] Plus(this double[,] first, double[] second, int channelIdx)
    {
      CheckSource(second);
      return Plus(first, second, channelIdx, 0, second.Length);
    }

    /// <summary>
    /// Деление значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="second">Массив делителей</param>
    /// <param name="startIdx">Начальный индекс в массиве делителей</param>
    /// <param name="length">Длина последовательности из массива делителей</param>
    /// <returns>Измененный массив</returns>
    public static double[] Divide(this double[] first, double[] second, int startIdx, int length)
    {
      CheckSource(first);
      CheckSource(second);

      startIdx = Math.Min(startIdx, second.Length);
      length = GetValidLength(first, startIdx, length);
      if (second.Skip(startIdx).Take(length).Any(v => Math.Abs(0 - v) < double.Epsilon))
        throw new ArgumentException("Массив делителей имеет нулевые значения");

      var dstIdx = 0;
      var endPos = startIdx + length;
      for (var i = startIdx; i < endPos; i++)
        first[dstIdx++] /= second[i];
      return first;
    }
    /// <summary>
    /// Деление значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="second">Массив делителей</param>
    /// <returns>Измененный массив</returns>
    public static double[] Divide(this double[] first, double[] second)
    {
      CheckSource(second);
      return Divide(first, second, 0, second.Length);
    }

    /// <summary>
    /// Деление значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="divider">Делитель</param>
    /// <param name="startIdx">Начальный индекс в изменяемом массиве</param>
    /// <param name="length">Длина изменяемой последовательности</param>
    /// <returns>Измененный массив</returns>
    public static double[] Divide(this double[] first, double divider, int startIdx, int length)
    {
      CheckSource(first);
      if (Math.Abs(0 - divider) < double.Epsilon)
        throw new ArgumentException("Нулевое значение делителя");

      startIdx = Math.Min(startIdx, first.Length);
      length = GetValidLength(first, startIdx, length);
      var endPos = startIdx + length;
      for (var i = startIdx; i < endPos; i++)
        first[i] /= divider;
      return first;
    }
    /// <summary>
    /// Деление значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="divider">Делитель</param>
    /// <returns>Измененный массив</returns>
    public static double[] Divide(this double[] first, double divider)
    {
      CheckSource(first);
      return Divide(first, divider, 0, first.Length);
    }

    /// <summary>
    /// Деление значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="second">Массив делителей</param>
    /// <param name="channelIdx">Индекс канала</param>
    /// <param name="startIdx">Начальный индекс в массиве делителей</param>
    /// <param name="length">Длина последовательности из массива делителей</param>
    /// <returns>Измененный массив</returns>
    public static double[,] Divide(this double[,] first, double[] second, int channelIdx, int startIdx, int length)
    {
      CheckSource(first);
      CheckSource(second);
      if (channelIdx < 0 || channelIdx >= first.GetLength(0))
        throw new ArgumentOutOfRangeException("channelIdx");

      startIdx = Math.Min(startIdx, second.Length);
      length = Math.Min(length, Math.Min(first.GetLength(channelIdx), second.Length - startIdx));
      if (second.Skip(startIdx).Take(length).Any(v => Math.Abs(0 - v) < double.Epsilon))
        throw new ArgumentException("Массив делителей имеет нулевые значения");

      var dstIdx = 0;
      var endPos = startIdx + length;
      for (var i = startIdx; i < endPos; i++)
        first[channelIdx, dstIdx++] /= second[i];
      return first;
    }
    /// <summary>
    /// Деление значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="divider">Делитель</param>
    /// <param name="channelIdx">Индекс канала</param>
    /// <returns>Измененный массив</returns>
    public static double[,] Divide(this double[,] first, double divider, int channelIdx)
    {
      CheckSource(first);
      if (channelIdx < 0 || channelIdx >= first.GetLength(0))
        throw new ArgumentOutOfRangeException("channelIdx");
      if (Math.Abs(0 - divider) < double.Epsilon)
        throw new ArgumentException("Нулевое значение делителя");

      var length = first.GetLength(channelIdx);
      for (var i = 0; i < length; i++)
        first[channelIdx, i] /= divider;
      return first;
    }


    /// <summary>
    /// Умножение значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="second">Массив множителей</param>
    /// <param name="startIdx">Начальный индекс в массиве множителей</param>
    /// <param name="length">Длина последовательности из массива множителей</param>
    /// <returns>Измененный массив</returns>
    public static double[] Multiply(this double[] first, double[] second, int startIdx, int length)
    {
      CheckSource(first);
      CheckSource(second);

      startIdx = Math.Min(startIdx, second.Length);
      length = GetValidLength(first, startIdx, length);

      var dstIdx = 0;
      var endPos = startIdx + length;
      for (var i = startIdx; i < endPos; i++)
        first[dstIdx++] *= second[i];
      return first;
    }
    /// <summary>
    /// Умножение значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="second">Массив множителей</param>
    /// <returns>Измененный массив</returns>
    public static double[] Multiply(this double[] first, double[] second)
    {
      CheckSource(second);
      return Multiply(first, second, 0, second.Length);
    }

    /// <summary>
    /// Умножение значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="multiplier">множитель</param>
    /// <param name="startIdx">Начальный индекс в изменяемом массиве</param>
    /// <param name="length">Длина изменяемой последовательности</param>
    /// <returns>Измененный массив</returns>
    public static double[] Multiply(this double[] first, double multiplier, int startIdx, int length)
    {
      CheckSource(first);

      startIdx = Math.Min(startIdx, first.Length);
      length = GetValidLength(first, startIdx, length);
      var endPos = startIdx + length;
      for (var i = startIdx; i < endPos; i++)
        first[i] *= multiplier;
      return first;
    }
    /// <summary>
    /// Умножение значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="multiplier">множитель</param>
    /// <returns>Измененный массив</returns>
    public static double[] Multiply(this double[] first, double multiplier)
    {
      CheckSource(first);
      return Multiply(first, multiplier, 0, first.Length);
    }

    /// <summary>
    /// Умножение значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="second">Массив множителей</param>
    /// <param name="channelIdx">Индекс канала</param>
    /// <param name="startIdx">Начальный индекс в массиве множителей</param>
    /// <param name="length">Длина последовательности из массива множителей</param>
    /// <returns>Измененный массив</returns>
    public static double[,] Multiply(this double[,] first, double[] second, int channelIdx, int startIdx, int length)
    {
      CheckSource(first);
      CheckSource(second);
      if (channelIdx < 0 || channelIdx >= first.GetLength(0))
        throw new ArgumentOutOfRangeException("channelIdx");

      startIdx = Math.Min(startIdx, second.Length);
      length = Math.Min(length, Math.Min(first.GetLength(channelIdx), second.Length - startIdx));

      var dstIdx = 0;
      var endPos = startIdx + length;
      for (var i = startIdx; i < endPos; i++)
        first[channelIdx, dstIdx++] *= second[i];
      return first;
    }
    /// <summary>
    /// Умножение значений элементов из first на значения элементов из second
    /// </summary>
    /// <param name="first">Изменяемый массив</param>
    /// <param name="multiplier">множитель</param>
    /// <param name="channelIdx">Индекс канала</param>
    /// <returns>Измененный массив</returns>
    public static double[,] Multiply(this double[,] first, double multiplier, int channelIdx)
    {
      CheckSource(first);
      if (channelIdx < 0 || channelIdx >= first.GetLength(0))
        throw new ArgumentOutOfRangeException("channelIdx");
      if (Math.Abs(0 - multiplier) < double.Epsilon)
        throw new ArgumentException("Нулевое значение делителя");

      var length = first.GetLength(channelIdx);
      for (var i = 0; i < length; i++)
        first[channelIdx, i] *= multiplier;
      return first;
    }

    public static T[] Concat<T>(params T[][] sources)
    {
      return Concat(size => new T[size], sources);
    }

    // ReSharper disable LoopCanBeConvertedToQuery
    public static T[] Concat<T>(Func<int, T[]> allocator, params T[][] sources)
    {
      var size = 0;
      foreach (var src in sources) {
        size += src.Length;
      }
      var result = allocator(size);
      var offset = 0;
      foreach (var src in sources) {
        Array.Copy(src, 0, result, offset, src.Length);
        offset += src.Length;
      }
      return result;
    }
    #endregion
    // ReSharper restore LoopCanBeConvertedToQuery

    #region Implementation
    // проверка на null
    // ReSharper disable once UnusedParameter.Local
    private static void CheckSource(object source)
    {
      if (null == source)
        throw new ArgumentNullException("source", "Null first in ArrayHelper::GetBytes");
    }

    // получение допустимой длины части массива для операций
    private static int GetValidLength<T>(this ICollection<T> source, int sourceStart, int length)
    {
      Debug.Assert(null != source);
      return Math.Max(Math.Min(length, source.Count - sourceStart), 0);
    }
    #endregion

  }

}
