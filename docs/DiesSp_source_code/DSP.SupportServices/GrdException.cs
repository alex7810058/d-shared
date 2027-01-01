using System;
using Guardant;

namespace DSP.SupportServices
{
  public class GrdException : Exception
  {
    public GrdException()
    {
      GrdError = GrdE.Internal;
    }

    public GrdException(GrdE code) : base(code.GetErrorText())
    {
      GrdError = code;
    }

    public GrdException(string message) : base(message)
    {
      GrdError = GrdE.Internal;
    }

    public GrdException(string message, GrdException innerException): base(message, innerException)
    {
      GrdError = innerException.GrdError;
    }

    public GrdException(string message, Exception innerException) : base(message, innerException)
    {
      GrdError = GrdE.Internal;
    }

    public GrdException(GrdE code, Exception innerException) : base(code.GetErrorText(), innerException)
    {
      GrdError = code;
    }

    public GrdE GrdError { get; set; }
  }
}
