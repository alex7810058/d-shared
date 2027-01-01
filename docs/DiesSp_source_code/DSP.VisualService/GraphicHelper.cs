using System;
using System.Drawing;
using System.Linq;
using Steema.TeeChart;
using Steema.TeeChart.Drawing;
using Steema.TeeChart.Styles;

namespace DSP.VisualService
{
  /// <summary> Вспомогательный класс работы с графиками </summary>
  public static class GraphicHelper
  {
    #region Methods
    /// <summary> Отображение результирующего графика </summary>
    public static void DrawResult(TChart chart, Array x, Array y, Color color,
      int penWidth, FillType filling, bool clearPlot)
    {
      if (clearPlot)
        chart.Series.Clear(); // очищаем чарт
      var ch = new Chart();
      BaseLine fl;
      if (filling == FillType.None)
        fl = new FastLine(ch) {Color = color, LinePen = {Width = penWidth}, Title = ""};
      else
      {
        var fillColor = filling == FillType.Color ? color : chart.Walls.Back.Color;
        fl = new Area(ch)
        {
          AreaLines = {Visible = false},
          Origin = 0,
          UseOrigin = true,
          Title = "",
          Brush = {Color = fillColor},
          LinePen = {Color = color, Width = penWidth}
        };       
      }
      fl.Add(x, y);
      chart.Series.Add(fl);
      fl.Title = "";
    }

    /// <summary> Рисование точки </summary>
    public static void DrawPoint(TChart tChart, Graphics3D g, double x, double y, Color color,
      int pointWidth)
    {
      g.Brush.Color = color;
      var xs = tChart.Axes.Bottom.CalcXPosValue(x);
      var ys = tChart.Axes.Left.CalcYPosValue(y);
      g.Ellipse(new Rectangle(xs - pointWidth, ys - pointWidth, 2*pointWidth, 2*pointWidth));
    }

    /// <summary> Масштабирование вдоль горизонтали </summary>
    public static void Zoom(double[] x, double[] y, TChart chart)
    {
      if (y == null || y.Length <= 0) return;
      chart.Axes.Left.Minimum = y.Min();
      chart.Axes.Left.Maximum = y.Max();
      var max = x[x.Length - 1];
      if (chart.Axes.Bottom.Minimum < 0 || chart.Axes.Bottom.Minimum >= max)
        chart.Axes.Bottom.Minimum = 0;
      if (chart.Axes.Bottom.Maximum > max)
        chart.Axes.Bottom.Maximum = max;
    }
    #endregion
  }
}