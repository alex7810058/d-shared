namespace DSP.Processors.Common
{
  partial class ZeroFillDlg
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      System.Windows.Forms.Label labelZeroFill;
      this.btOK = new System.Windows.Forms.Button();
      this.btCancel = new System.Windows.Forms.Button();
      this.numFullSize = new System.Windows.Forms.NumericUpDown();
      labelZeroFill = new System.Windows.Forms.Label();
      ((System.ComponentModel.ISupportInitialize)(this.numFullSize)).BeginInit();
      this.SuspendLayout();
      // 
      // labelZeroFill
      // 
      labelZeroFill.AutoSize = true;
      labelZeroFill.Location = new System.Drawing.Point(44, 18);
      labelZeroFill.Name = "labelZeroFill";
      labelZeroFill.Size = new System.Drawing.Size(103, 13);
      labelZeroFill.TabIndex = 0;
      labelZeroFill.Text = "Длина результата:";
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 48);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 2;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 48);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 3;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // numFullSize
      // 
      this.numFullSize.Location = new System.Drawing.Point(167, 16);
      this.numFullSize.Maximum = new decimal(new int[] {
            100000000,
            0,
            0,
            0});
      this.numFullSize.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numFullSize.Name = "numFullSize";
      this.numFullSize.Size = new System.Drawing.Size(80, 20);
      this.numFullSize.TabIndex = 1;
      this.numFullSize.Value = new decimal(new int[] {
            1600,
            0,
            0,
            0});
      // 
      // ZeroFillDlg
      // 
      this.AcceptButton = this.btOK;
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 86);
      this.Controls.Add(labelZeroFill);
      this.Controls.Add(this.numFullSize);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.Name = "ZeroFillDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Дополнение нулями:";
      ((System.ComponentModel.ISupportInitialize)(this.numFullSize)).EndInit();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.NumericUpDown numFullSize;
  }
}