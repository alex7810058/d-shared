using System;

namespace DAL
{
  public sealed class DalException : Exception
  {
    public string CmdText;
    public string Method;

    public DalException(string message, Exception innerException, string cmd=null, string method=null)
      : base(message, innerException)
    {
      Source = "DbEngine";
      CmdText = cmd;
      Method = method;
    }
  }
}