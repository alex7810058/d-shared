using System;

namespace DSP.VisualService
{
  public class CursorEventArgs : EventArgs
  {
    public CursorEventArgs(CursorType type, double xValue)
    {
      PointType = type;
      XValue = xValue;
    }

    public CursorType PointType { get; private set; }
    public double XValue { get; private set; }
  }
}
