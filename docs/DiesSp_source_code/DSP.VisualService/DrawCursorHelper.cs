using System;
using System.Collections.Generic;
using System.Drawing;
using Steema.TeeChart;
using Steema.TeeChart.Drawing;
using Steema.TeeChart.Styles;

namespace DSP.VisualService
{
  /// <summary> Рисование курсоров </summary>
  public static class CursorHelper
  {
    #region Fields
    public static Color MainColor = Color.Yellow;
    public static Color FixedPointColor = Color.Red;
    public static int PointCaptionX = 5;
    public static int PointCaptionY = 5;
    public static int PointRadius = 4;
    public static string PointCaptionFormat = "({0:G5}, {1:G5})";
    #endregion

    #region Methods
    /// <summary> Расчет точки функции</summary>
    public static PointDouble CalcPoint(this Series series, bool interpolate, double xval)
    {
      var x = xval;
      var y = interpolate ? Interpolate(series, x) : Snap(series, ref x);
      return new PointDouble(x, y);
    }

    /// <summary> Интерполяция значения в точке </summary>
    public static double Interpolate(this Series series, double xvalue)
    {
      if (series.XValues.Count < 2) return 0.0;
      var firstValue = series.XValues.Value[0];
      var idx = (int)Math.Ceiling((xvalue - firstValue) / (series.XValues.Value[1] - firstValue));
      idx = Math.Max(1, idx);
      if (idx > series.Count + 5) return 0.0; // Интерполяция за пределы не более чем на 5 точек
      idx = Math.Min(idx, series.Count - 1);
      if (idx <= 0) return 0.0;
      var dx = series.XValues[idx] - series.XValues[idx - 1];
      var dy = series.YValues[idx] - series.YValues[idx - 1];
      // ReSharper disable once CompareOfFloatsByEqualityOperator
      return dx != 0.0 ? (xvalue - series.XValues[idx - 1]) * dy / dx + series.YValues[idx - 1] : 0.0;
    }

    /// <summary> Прикрепление к ближайшей точке </summary>
    public static double Snap(this Series series, ref double xvalue)
    {
      if (series.XValues.Count == 0) return 0.0;
      var firstValue = series.XValues.Value[0];
      var idx = (int)Math.Round((xvalue - firstValue) / (series.XValues.Value[1] - firstValue));
      idx = Math.Min(Math.Max(0, idx), series.Count - 1);
      xvalue = series.XValues[idx];
      return series.YValues[idx];
    }

    /// <summary> Рисование метки в точке функции</summary>
    private static void DrawPoint(TChart chart, Series series, Graphics3D g, PointDouble val, Color color)
    {
      g.Brush.Visible = true;
      g.Brush.Solid = true;
      g.Brush.Color = color;
      var x = series.GetHorizAxis.CalcXPosValue(val.X);
      var y = series.GetVertAxis.CalcYPosValue(val.Y);
      var d = 2 * PointRadius;
      var rect = new Rectangle(x - PointRadius, y - PointRadius, d, d);
      var z = chart.Axes.Depth.CalcXPosValue(series.ZOrder);
      g.Ellipse(rect, z);
    }

    /// <summary> Расчет и рисование метки в точке функции </summary>
    private static PointDouble CalcAndDrawPoint(TChart chart, Series series, Graphics3D g, Color color,
      double xval, bool interpolate)
    {
      var point = CalcPoint(series, interpolate, xval);
      DrawPoint(chart, series, g, point, color);
      return point;
    }

    /// <summary> Рисование стандартного курсора </summary>
    public static PointDouble DrawDefaultCursor(this TChart chart, Series series, Graphics3D g, double xval, bool interpolate)
    {
      var point = CalcPoint(series, interpolate, xval);
      DrawPoint(chart, series, g, point, MainColor);
      return point;
    }

    /// <summary> Рисование стандартного курсора с фиксированной точкой </summary>
    private static PointDouble DrawDefaultFixedCursor(TChart chart, Series series, Graphics3D g, ref double fixedXval,
      double xval, bool interpolate)
    {
      var fixedPoint = CalcAndDrawPoint(chart, series, g, FixedPointColor, fixedXval, interpolate);
      fixedXval = fixedPoint.X;
      fixedPoint = DrawDefaultCursor(chart, series, g, xval, interpolate);
      return fixedPoint;
    }

    /// <summary> Поиск индекса ближайшего пика </summary>
    public static int FindPeak(this Series series, int idx)
    {
      var ys = series.YValues;
      if (idx == 0 || idx == ys.Value.Length - 1
        || ys[idx] > ys[idx - 1] && ys[idx] > ys[idx + 1])
        return idx;
      var move = idx - 1;
      for (; move > 0; move--) // поиск слева
        if (ys[move] > ys[move - 1] && ys[move] > ys[move + 1])
          break;
      var left = move;
      move = idx + 1;
      for (; move < ys.Value.Length - 1; move++) // поиск справа
        if (ys[move] > ys[move - 1] && ys[move] > ys[move + 1])
          break;
      return (2 * idx < left + move) ? left : move; // выбираем ближайший из пиков слева и справа
    }

    /// <summary> Расчет координат пика </summary>
    public static int FindPeak(this Series series, double xval)
    {
      var firstValue = series.XValues.Value[0];
      var idx = (int)Math.Round((xval - firstValue) / (series.XValues.Value[1] - firstValue));
      idx = Math.Min(Math.Max(0, idx), series.Count - 1);
      return FindPeak(series, idx);
    }

    ///// <summary> Рисование курсора типа Пик </summary>
    //public static void DrawPeakCursor(TChart chart, Series peakSeries, Series series, Graphics3D g, double curPointX)
    //{
    //  if (series.XValues.Count == 0) return;
    //  PointDouble point;
    //  CalcPeak(peakSeries, series, curPointX, out point);
    //  DrawPoint(chart, series, g, point, MainColor);
    //  g.TextOut(PointCaptionX, PointCaptionY, String.Format(PointCaptionFormat, point.X, point.Y));
    //}

    // ReSharper disable CompareOfFloatsByEqualityOperator
    /// <summary> Рисование курсора типа Ряды </summary>
    public static void DrawRowMarkers(this TChart chart, Series series, Graphics3D g, double fixedXval, double xval,
      out List<PointDouble> points, bool interpolate)
    {
      points = new List<PointDouble>();
      var point = DrawDefaultFixedCursor(chart, series, g, ref fixedXval, xval, interpolate);
      points.Add(point);
      var xstep = point.X - fixedXval;
      for (var i = 0; i < 10; i++)
      {
        point.X += xstep;
        var tmp = CalcAndDrawPoint(chart, series, g, MainColor, point.X, interpolate);
        points.Add(tmp);
        //if (tmp.X == 0.0 || tmp.X == series.XValues[series.XValues.Value.Length - 1]) break;
      }
    }
    // ReSharper restore CompareOfFloatsByEqualityOperator

    /// <summary> Рисование курсора типа Полоса 1 </summary>
    public static void DrawBand1Markers(this TChart chart, Series series, Graphics3D g, double fixedXval,
      double xval, out List<PointDouble> points, bool interpolate)
    {
      points = new List<PointDouble>();
      var point = DrawDefaultFixedCursor(chart, series, g, ref fixedXval, xval, interpolate);
      points.Add(point);
      var tmp = CalcAndDrawPoint(chart, series, g, MainColor, 2 * fixedXval - point.X, interpolate);
      points.Add(tmp);
      tmp = CalcAndDrawPoint(chart, series, g, MainColor, Math.Abs(point.X - fixedXval), interpolate);
      points.Add(tmp);
    }

    /// <summary> Рисование курсора типа Полоса 2 </summary>
    public static void DrawBand2Markers(this TChart chart, Series series, Graphics3D g, double fixedXval,
      double xval, out List<PointDouble> points, bool interpolate)
    {
      points = new List<PointDouble>();
      var point = DrawDefaultFixedCursor(chart, series, g, ref fixedXval, xval, interpolate);
      points.Add(point);
      var tmp = CalcAndDrawPoint(chart, series, g, MainColor, 2 * fixedXval - point.X, interpolate);
      points.Add(tmp);
    }
    #endregion
  }
}
